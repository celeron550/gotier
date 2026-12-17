package tierlist

import (
	"errors"
	"fmt"

	"slices"
)

// Erros padrão do pacote para facilitar a validação de regras de negócio
var (
	ErrRankNotFound    = errors.New("rank não encontrado na tierlist")
	ErrItemNotFound    = errors.New("item não encontrado na tierlist")
	ErrItemExists      = errors.New("item já existe na tierlist")
	ErrRankExists      = errors.New("rank já existe na tierlist")
	ErrIndexOutOfRange = errors.New("índice do rank fora do intervalo")
)

// Rank representa o identificador da linha (ex: "S", "A", "B")
type Rank string

// Tier representa uma linha individual de classificação
type Tier[T comparable] struct {
	Rank    Rank   `json:"rank"`
	Color   string `json:"color"`
	Members []T    `json:"members"`
}

// TierList gerencia todo o quadro de classificação e o banco de reservas
type TierList[T comparable] struct {
	Title string     `json:"title"`
	Tiers []*Tier[T] `json:"tiers"`
	Pool  []T        `json:"pool"`
}

// Ranking define o contrato de comportamento da TierList
type Ranking[T comparable] interface {
	AddToPool(item T) error
	Assign(item T, target Rank) error          // sai do Pool e entra num Rank
	Move(item T, target Rank, index int) error // move entra ranks
	Remove(item T) error

	GetTier(rank Rank) (*Tier[T], error)
	AddTier(rank Rank, color string) error
	RemoveTier(rank Rank, returnToPool bool) error
	SwapTiers(from, to Rank) error
	UpdateTier(oldRank, newRank Rank, newColor string)
}

// NewTierList cria uma nova instância já configurada com os ranks clássicos (S, A, B, C, D)
func NewTierList[T comparable](title string) *TierList[T] {
	return &TierList[T]{
		Title: title,
		Tiers: []*Tier[T]{
			{Rank: "S", Color: "#FF7F7F", Members: make([]T, 0)},
			{Rank: "A", Color: "#FFBF7F", Members: make([]T, 0)},
			{Rank: "B", Color: "#FFDF7F", Members: make([]T, 0)},
			{Rank: "C", Color: "#FFFF7F", Members: make([]T, 0)},
			{Rank: "D", Color: "#BFFF7F", Members: make([]T, 0)},
		},
		Pool: make([]T, 0),
	}
}

// AddToPool insere uma nova obra no banco de reservas (itens não classificados)
func (tl *TierList[T]) AddToPool(item T) error {
	if tl.exists(item) {
		return ErrItemExists
	}
	tl.Pool = append(tl.Pool, item)
	return nil
}

// Assign move um item (seja do Pool ou de outra Tier) para o Rank de destino
func (tl *TierList[T]) Assign(item T, target Rank) error {
	targetTier, err := tl.GetTier(target)
	if err != nil {
		return err
	}

	tl.deleteFromAnywhere(item)

	targetTier.Members = append(targetTier.Members, item)
	return nil
}

// Remove apaga completamente um item da TierList (tanto das Tiers quanto do Pool)
func (tl *TierList[T]) Remove(item T) error {
	if !tl.deleteFromAnywhere(item) {
		return ErrItemNotFound
	}
	return nil
}

// GetTier busca e retorna o ponteiro para a Tier correspondente ao Rank informado
func (tl *TierList[T]) GetTier(rank Rank) (*Tier[T], error) {
	for _, t := range tl.Tiers {
		if t.Rank == rank {
			return t, nil
		}
	}
	return nil, fmt.Errorf("%w: %s", ErrRankNotFound, rank)
}

// AddTier adiciona uma nova Tier customizada ao final da TierList
func (tl *TierList[T]) AddTier(rank Rank, color string) error {
	if _, err := tl.GetTier(rank); err == nil {
		return fmt.Errorf("%w: %s", ErrRankExists, rank)
	}
	tl.Tiers = append(tl.Tiers, &Tier[T]{
		Rank:    rank,
		Color:   color,
		Members: make([]T, 0),
	})
	return nil
}

// RemoveTier remove a tier informada e devolve todos os seus membros para o Pool.
func (tl *TierList[T]) RemoveTier(rank Rank) error {
	targetIdx := -1
	for i, t := range tl.Tiers {
		if t.Rank == rank {
			targetIdx = i
			break
		}
	}
	if targetIdx == -1 {
		return fmt.Errorf("tier %q não encontrada", rank)
	}

	// Devolve os itens para o Pool antes de apagar a linha
	tl.Pool = append(tl.Pool, tl.Tiers[targetIdx].Members...)

	// Remove a tier do slice
	tl.Tiers = append(tl.Tiers[:targetIdx], tl.Tiers[targetIdx+1:]...)
	return nil
}

// SwapTiers troca a posição vertical entre duas Tiers
func (tl *TierList[T]) SwapTiers(rankA, rankB Rank) error {
	idxA := slices.IndexFunc(tl.Tiers, func(t *Tier[T]) bool {
		return t.Rank == rankA
	})
	if idxA == -1 {
		return fmt.Errorf("%w: %s", ErrRankNotFound, rankA)
	}

	idxB := slices.IndexFunc(tl.Tiers, func(t *Tier[T]) bool {
		return t.Rank == rankB
	})
	if idxB == -1 {
		return fmt.Errorf("%w: %s", ErrRankNotFound, rankB)
	}

	tl.Tiers[idxA], tl.Tiers[idxB] = tl.Tiers[idxB], tl.Tiers[idxA]

	return nil
}

// Move posiciona um item em um índice específico (0-based) dentro da Tier de destino.
// Funciona tanto para reordenar dentro da mesma Tier quanto para mover vindo de outra Tier ou do Pool.
func (tl *TierList[T]) Move(item T, target Rank, index int) error {
	targetTier, err := tl.GetTier(target)
	if err != nil {
		return err
	}

	tl.deleteFromAnywhere(item)
	if index < 0 || index > len(targetTier.Members) {
		return fmt.Errorf("%w: índice %d (máximo permitido: %d)", ErrIndexOutOfRange, index, len(targetTier.Members))
	}

	targetTier.Members = slices.Insert(targetTier.Members, index, item)

	return nil
}

// UpdateTier altera o nome (rank) e/ou a cor de uma tier existente.
func (tl *TierList[T]) UpdateTier(oldRank, newRank Rank, newColor string) error {
	targetIdx := -1
	for i, t := range tl.Tiers {
		if t.Rank == oldRank {
			targetIdx = i
			break
		}
	}
	if targetIdx == -1 {
		return fmt.Errorf("tier %q não encontrada", oldRank)
	}

	// Se o usuário mudou o nome, garante que não existe outra tier com o mesmo nome
	if newRank != oldRank {
		for _, t := range tl.Tiers {
			if t.Rank == newRank {
				return fmt.Errorf("já existe uma tier com o nome %q", newRank)
			}
		}
	}

	tl.Tiers[targetIdx].Rank = newRank
	if newColor != "" {
		tl.Tiers[targetIdx].Color = newColor
	}

	return nil
}

// --- metodos auxiliares privados ---

// exists verifica se o item já está cadastrado no Pool ou em alguma Tier
func (tl *TierList[T]) exists(item T) bool {
	if slices.Contains(tl.Pool, item) {
		return true
	}
	for _, t := range tl.Tiers {
		if slices.Contains(t.Members, item) {
			return true
		}
	}
	return false
}

// deleteFromAnywhere procura o item no Pool e em todas as Tiers, removendo-o se encontrar
func (tl *TierList[T]) deleteFromAnywhere(item T) bool {
	// Procura e remove no Pool
	if idx := slices.Index(tl.Pool, item); idx != -1 {
		tl.Pool = slices.Delete(tl.Pool, idx, idx+1)
		return true
	}

	// Procura e remove nas Tiers
	for _, t := range tl.Tiers {
		if idx := slices.Index(t.Members, item); idx != -1 {
			t.Members = slices.Delete(t.Members, idx, idx+1)
			return true
		}
	}

	return false
}


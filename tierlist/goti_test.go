package tierlist

import (
	"errors"
	"os"
	"slices"
	"testing"
)

func TestNewTierList(t *testing.T) {
	tl := NewTierList[string]("Melhores Filmes")

	if tl.Title != "Melhores Filmes" {
		t.Errorf("esperava título 'Melhores Filmes', obteve %q", tl.Title)
	}

	if len(tl.Tiers) != 5 {
		t.Fatalf("esperava 5 tiers padrão (S-D), obteve %d", len(tl.Tiers))
	}

	expectedRanks := []Rank{"S", "A", "B", "C", "D"}
	for i, r := range expectedRanks {
		if tl.Tiers[i].Rank != r {
			t.Errorf("posição %d: esperava rank %s, obteve %s", i, r, tl.Tiers[i].Rank)
		}
	}

	if len(tl.Pool) != 0 {
		t.Errorf("esperava Pool vazio, obteve %d itens", len(tl.Pool))
	}
}

func TestAddToPool_AndUniqueness(t *testing.T) {
	tl := NewTierList[string]("Jogos")

	if err := tl.AddToPool("Zelda"); err != nil {
		t.Fatalf("erro inesperado ao adicionar Zelda: %v", err)
	}

	// Não deve permitir duplicata no Pool
	if err := tl.AddToPool("Zelda"); !errors.Is(err, ErrItemExists) {
		t.Errorf("esperava ErrItemExists para item no Pool, obteve %v", err)
	}

	// Move para Tier S e tenta adicionar novamente no Pool
	if err := tl.Assign("Zelda", "S"); err != nil {
		t.Fatalf("erro inesperado ao mover Zelda para S: %v", err)
	}
	if err := tl.AddToPool("Zelda"); !errors.Is(err, ErrItemExists) {
		t.Errorf("esperava ErrItemExists para item já classificado em S, obteve %v", err)
	}
}

func TestAssign_MovesBetweenPoolAndTiers(t *testing.T) {
	tl := NewTierList[string]("Animes")
	_ = tl.AddToPool("Fullmetal Alchemist")

	// Move do Pool para Rank S
	if err := tl.Assign("Fullmetal Alchemist", "S"); err != nil {
		t.Fatalf("erro ao atribuir ao rank S: %v", err)
	}

	if len(tl.Pool) != 0 {
		t.Errorf("esperava Pool vazio após Assign, obteve %v", tl.Pool)
	}

	tierS, _ := tl.GetTier("S")
	if !slices.Contains(tierS.Members, "Fullmetal Alchemist") {
		t.Errorf("esperava item no rank S")
	}

	// Move de Rank S para Rank A (deve sair de S automaticamente)
	if err := tl.Assign("Fullmetal Alchemist", "A"); err != nil {
		t.Fatalf("erro ao mover para rank A: %v", err)
	}

	if slices.Contains(tierS.Members, "Fullmetal Alchemist") {
		t.Errorf("item não foi removido do rank S após ser movido para A")
	}

	tierA, _ := tl.GetTier("A")
	if !slices.Contains(tierA.Members, "Fullmetal Alchemist") {
		t.Errorf("esperava item no rank A")
	}

	// Rank inexistente deve retornar ErrRankNotFound
	if err := tl.Assign("Fullmetal Alchemist", "Z"); !errors.Is(err, ErrRankNotFound) {
		t.Errorf("esperava ErrRankNotFound, obteve %v", err)
	}
}

func TestMove_ReorderWithinSameTier(t *testing.T) {
	tl := NewTierList[string]("Livros")
	_ = tl.Assign("Duna", "S")
	_ = tl.Assign("1984", "S")
	_ = tl.Assign("O Hobbit", "S")

	// Move "O Hobbit" (índice 2) para o início (índice 0)
	if err := tl.Move("O Hobbit", "S", 0); err != nil {
		t.Fatalf("erro inesperado ao reordenar: %v", err)
	}

	tierS, _ := tl.GetTier("S")
	expected := []string{"O Hobbit", "Duna", "1984"}
	if !slices.Equal(tierS.Members, expected) {
		t.Errorf("esperava ordem %v, obteve %v", expected, tierS.Members)
	}

	// Move "O Hobbit" (índice 0) para o final (índice 2)
	if err := tl.Move("O Hobbit", "S", 2); err != nil {
		t.Fatalf("erro inesperado ao mover para o final: %v", err)
	}

	expectedEnd := []string{"Duna", "1984", "O Hobbit"}
	if !slices.Equal(tierS.Members, expectedEnd) {
		t.Errorf("esperava ordem %v, obteve %v", expectedEnd, tierS.Members)
	}

	// Índice inválido deve retornar ErrIndexOutOfRange
	if err := tl.Move("Duna", "S", 10); !errors.Is(err, ErrIndexOutOfRange) {
		t.Errorf("esperava ErrIndexOutOfRange, obteve %v", err)
	}
}

func TestRemove(t *testing.T) {
	tl := NewTierList[string]("Músicas")
	_ = tl.AddToPool("Música A")
	_ = tl.Assign("Música B", "A")

	if err := tl.Remove("Música A"); err != nil {
		t.Fatalf("erro ao remover do Pool: %v", err)
	}
	if err := tl.Remove("Música B"); err != nil {
		t.Fatalf("erro ao remover da Tier A: %v", err)
	}

	// Tentar remover item inexistente
	if err := tl.Remove("Música Fantasma"); !errors.Is(err, ErrItemNotFound) {
		t.Errorf("esperava ErrItemNotFound, obteve %v", err)
	}
}

func TestTierManagement(t *testing.T) {
	tl := NewTierList[string]("Séries")

	// AddTier
	if err := tl.AddTier("S+", "#FF4F4F"); err != nil {
		t.Fatalf("erro ao criar tier S+: %v", err)
	}
	if err := tl.AddTier("S+", "#000000"); !errors.Is(err, ErrRankExists) {
		t.Errorf("esperava ErrRankExists ao duplicar rank, obteve %v", err)
	}

	// SwapTiers
	if err := tl.SwapTiers("S", "S+"); err != nil {
		t.Fatalf("erro ao trocar tiers: %v", err)
	}
	if tl.Tiers[0].Rank != "S+" {
		t.Errorf("esperava S+ na primeira posição, obteve %s", tl.Tiers[0].Rank)
	}

	// RemoveTier com returnToPool = true
	_ = tl.Assign("Breaking Bad", "D")
	if err := tl.RemoveTier("D"); err != nil {
		t.Fatalf("erro ao remover tier D: %v", err)
	}
	if _, err := tl.GetTier("D"); !errors.Is(err, ErrRankNotFound) {
		t.Errorf("tier D ainda existe após remoção")
	}
	if !slices.Contains(tl.Pool, "Breaking Bad") {
		t.Errorf("esperava que 'Breaking Bad' voltasse para o Pool")
	}
}
func TestSaveAndLoadTierFile(t *testing.T) {
	dir := t.TempDir()
	tierPath := dir + "/jogos.tier"
	imgSrc := dir + "/capa_fake.png"
	extractDir := dir + "/extraidas"

	// Cria uma "imagem" falsa para testar o empacotamento
	if err := os.WriteFile(imgSrc, []byte("conteudo-png-fake"), 0o644); err != nil {
		t.Fatalf("falha ao criar imagem fake: %v", err)
	}

	tl := NewTierList[string]("RPGs")
	_ = tl.Assign("Elden Ring", "S")
	_ = tl.AddToPool("Skyrim")

	// Salva no formato .tier
	if err := tl.SaveTierFile(tierPath, map[string]string{"elden.png": imgSrc}); err != nil {
		t.Fatalf("erro ao salvar .tier: %v", err)
	}

	// Carrega de volta e extrai imagens
	loaded, err := LoadTierFile[string](tierPath, extractDir)
	if err != nil {
		t.Fatalf("erro ao carregar .tier: %v", err)
	}

	if loaded.Title != "RPGs" {
		t.Errorf("esperava título 'RPGs', obteve %q", loaded.Title)
	}

	tierS, _ := loaded.GetTier("S")
	if !slices.Equal(tierS.Members, []string{"Elden Ring"}) {
		t.Errorf("membros da tier S não batem: %v", tierS.Members)
	}

	// Confirma se a imagem foi extraída com o conteúdo intacto
	imgData, err := os.ReadFile(extractDir + "/elden.png")
	if err != nil || string(imgData) != "conteudo-png-fake" {
		t.Errorf("imagem não foi extraída corretamente: err=%v, data=%q", err, string(imgData))
	}
}

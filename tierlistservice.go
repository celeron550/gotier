package main

import (
	"fmt"
	"io"
	"os"
	"path/filepath"
	"time"
	"strings"
	"github.com/wailsapp/wails/v3/pkg/application"
	"goti/gotier-app/tierlist"
	"encoding/base64"
)

// MediaItem é o item concreto que a interface gráfica renderiza.
type MediaItem struct {
	ID    string `json:"id"`
	Title string `json:"title"`
	Image string `json:"image"`
}

// TierListService é o serviço exposto para o frontend no Wails v3
type TierListService struct {
	tl         *tierlist.TierList[MediaItem]
	imagesDir  string
	imageFiles map[string]string
}

func NewTierListService() *TierListService {
	return &TierListService{
		tl:         tierlist.NewTierList[MediaItem]("Minha TierList"),
		imagesDir:  "./cache_images",
		imageFiles: make(map[string]string),
	}
}

// --- Métodos expostos automaticamente para o JavaScript/TypeScript ---

func (s *TierListService) GetState() *tierlist.TierList[MediaItem] {
	return s.tl
}

func (s *TierListService) AddItem(id, title, imageName string) (*tierlist.TierList[MediaItem], error) {
	item := MediaItem{ID: id, Title: title, Image: imageName}
	if err := s.tl.AddToPool(item); err != nil {
		return nil, err
	}
	return s.tl, nil
}

func (s *TierListService) MoveItem(item MediaItem, targetRank string, index int) (*tierlist.TierList[MediaItem], error) {
	if err := s.tl.Move(item, tierlist.Rank(targetRank), index); err != nil {
		return nil, err
	}
	return s.tl, nil
}

func (s *TierListService) AddTier(rank, color string) (*tierlist.TierList[MediaItem], error) {
	if err := s.tl.AddTier(tierlist.Rank(rank), color); err != nil {
		return nil, err
	}
	return s.tl, nil
}

func (s *TierListService) SaveFile() (string, error) {
	app := application.Get()
	destPath, err := app.Dialog.SaveFile().
		SetMessage("Salvar TierList").
		SetFilename("minha_lista.tier").
		AddFilter("Arquivos TierList (*.tier)", "*.tier").
		PromptForSingleSelection()
	if err != nil || destPath == "" {
		return "", err
	}

	if err := s.tl.SaveTierFile(destPath, s.imageFiles); err != nil {
		return "", err
	}
	return destPath, nil
}

func (s *TierListService) OpenFile() (*tierlist.TierList[MediaItem], error) {
	app := application.Get()
	srcPath, err := app.Dialog.OpenFile().
		SetMessage("Abrir TierList").
		AddFilter("Arquivos TierList (*.tier)", "*.tier").
		PromptForSingleSelection()
	if err != nil || srcPath == "" {
		return s.tl, err
	}

	loaded, err := tierlist.LoadTierFile[MediaItem](srcPath, s.imagesDir)
	if err != nil {
		return nil, err
	}
	s.tl = loaded

	// Atualiza o mapa de imagens conhecidas na pasta extraída
	clear(s.imageFiles)
	for _, t := range s.tl.Tiers {
		for _, m := range t.Members {
			if m.Image != "" {
				s.imageFiles[m.Image] = filepath.Join(s.imagesDir, m.Image)
			}
		}
	}
	for _, m := range s.tl.Pool {
		if m.Image != "" {
			s.imageFiles[m.Image] = filepath.Join(s.imagesDir, m.Image)
		}
	}

	return s.tl, nil
}

// PickImage abre o seletor nativo de imagens, copia a foto para cache_images
// e retorna o nome salvo (ex: "1734471234567_zelda.png") para ser usado no card e no .tier.
func (s *TierListService) PickImage() (string, error) {
	app := application.Get()
	srcPath, err := app.Dialog.OpenFile().
		SetMessage("Escolher imagem").
		AddFilter("Imagens (*.png, *.jpg, *.jpeg, *.webp)", "*.png;*.jpg;*.jpeg;*.webp").
		PromptForSingleSelection()
	if err != nil || srcPath == "" {
		return "", err
	}

	if err := os.MkdirAll(s.imagesDir, 0o755); err != nil {
		return "", err
	}

	ext := filepath.Ext(srcPath)
	fileName := fmt.Sprintf("%d%s", time.Now().UnixNano(), ext)
	destPath := filepath.Join(s.imagesDir, fileName)

	srcFile, err := os.Open(srcPath)
	if err != nil {
		return "", err
	}
	defer srcFile.Close()

	destFile, err := os.Create(destPath)
	if err != nil {
		return "", err
	}
	defer destFile.Close()

	if _, err := io.Copy(destFile, srcFile); err != nil {
		return "", err
	}

	// Registra no mapa para que SaveFile() empacote automaticamente no .tier
	s.imageFiles[fileName] = destPath
	return fileName, nil
}

// UpdateTier atualiza o nome e a cor de uma tier existente e devolve o estado novo.
func (s *TierListService) UpdateTier(oldRank, newRank, newColor string) (*tierlist.TierList[MediaItem], error) {
	if err := s.tl.UpdateTier(tierlist.Rank(oldRank), tierlist.Rank(newRank), newColor); err != nil {
		return nil, err
	}
	return s.tl, nil
}

// RemoveTier exclui uma tier e devolve os itens dela para o Pool.
func (s *TierListService) RemoveTier(rank string) (*tierlist.TierList[MediaItem], error) {
	if err := s.tl.RemoveTier(tierlist.Rank(rank)); err != nil {
		return nil, err
	}
	return s.tl, nil
}

// SetTitle altera o título principal da TierList.
func (s *TierListService) SetTitle(newTitle string) *tierlist.TierList[MediaItem] {
	if newTitle != "" {
		s.tl.Title = newTitle
	}
	return s.tl
}

// cleanTitleFromFilename transforma "super_mario-world.png" em "super mario world"
func cleanTitleFromFilename(filename string) string {
	base := filepath.Base(filename)
	name := strings.TrimSuffix(base, filepath.Ext(base))
	name = strings.ReplaceAll(name, "_", " ")
	name = strings.ReplaceAll(name, "-", " ")
	return strings.TrimSpace(name)
}

// AddItemFromBase64 salva uma imagem enviada pelo frontend (drag & drop / input multiple)
// e já adiciona o item no Pool.
func (s *TierListService) AddItemFromBase64(title string, filename string, dataURL string) (*tierlist.TierList[MediaItem], error) {
	if strings.TrimSpace(title) == "" {
		title = cleanTitleFromFilename(filename)
	}

	// Remove o prefixo "data:image/png;base64," se existir
	parts := strings.SplitN(dataURL, ",", 2)
	rawB64 := dataURL
	if len(parts) == 2 {
		rawB64 = parts[1]
	}

	decoded, err := base64.StdEncoding.DecodeString(rawB64)
	if err != nil {
		return nil, fmt.Errorf("erro ao decodificar imagem: %w", err)
	}

	ext := filepath.Ext(filename)
	if ext == "" {
		ext = ".png"
	}

	if err := os.MkdirAll("./cache_images", 0o755); err != nil {
		return nil, err
	}

	savedName := fmt.Sprintf("%d_%s%s", time.Now().UnixNano(), strings.ReplaceAll(title, " ", "_"), ext)
	dstPath := filepath.Join("./cache_images", savedName)

	if err := os.WriteFile(dstPath, decoded, 0o644); err != nil {
		return nil, err
	}

	item := MediaItem{
			ID:    fmt.Sprintf("%d", time.Now().UnixNano()),
			Title: title,     // se o campo na sua struct se chamar Title
			Image: savedName, // APENAS o nome do arquivo, sem "/images/"
		}
	s.tl.Pool = append(s.tl.Pool, item)
	return s.tl, nil
}

func (s *TierListService) SwapTiers(rankA, rankB string) (*tierlist.TierList[MediaItem], error) {
	if err := s.tl.SwapTiers(tierlist.Rank(rankA), tierlist.Rank(rankB)); err != nil {
		return nil, err
	}
	return s.tl, nil
}
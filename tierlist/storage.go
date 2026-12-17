package tierlist

import (
	"archive/zip"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"
)

const manifestFilename = "dados.json"

// SaveTierFile salva a TierList em um arquivo único (.tier), que é um ZIP contendo
// o dados.json e, opcionalmente, os arquivos de imagem na pasta "images/".
//
// O parâmetro images mapeia o nome desejado dentro do zip (ex: "zelda.png")
// para o caminho real do arquivo no disco (ex: "./tmp/zelda.png"). Passe nil se não houver imagens.

func (tl *TierList[T]) SaveTierFile(destPath string, images map[string]string) error {
	if !strings.HasSuffix(strings.ToLower(destPath), ".tier") {
		destPath += ".tier"
	}

	outFile, err := os.Create(destPath)
	if err != nil {
		return fmt.Errorf("erro ao criar arquivo %s: %w", destPath, err)
	}
	defer outFile.Close()

	zipWriter := zip.NewWriter(outFile)
	defer zipWriter.Close()

	jsonData, err := json.MarshalIndent(tl, "", "  ")
	if err != nil {
		return fmt.Errorf("erro ao serializar TierList para JSON: %w", err)
	}

	manifestWriter, err := zipWriter.Create(manifestFilename)
	if err != nil {
		return fmt.Errorf("erro ao criar %s no arquivo .tier: %w", manifestFilename, err)
	}
	if _, err := manifestWriter.Write(jsonData); err != nil {
		return fmt.Errorf("erro ao escrever %s: %w", manifestFilename, err)
	}

	for zipName, diskPath := range images {
		if err := addFileToZip(zipWriter, diskPath, filepath.Join("images", zipName)); err != nil {
			return fmt.Errorf("erro ao empacotar imagem %s: %w", diskPath, err)
		}
	}

	return nil
}

// LoadTierFile carrega uma TierList a partir de um arquivo .tier.
// Se extractImagesDir não for vazio, todas as imagens de "images/" serão extraídas para essa pasta.
func LoadTierFile[T comparable](srcPath string, extractImagesDir string) (*TierList[T], error) {
	zipReader, err := zip.OpenReader(srcPath)
	if err != nil {
		return nil, fmt.Errorf("erro ao abrir arquivo .tier %s: %w", srcPath, err)
	}
	defer zipReader.Close()

	var tl *TierList[T]

	for _, f := range zipReader.File {
		// 1. Lê o manifesto JSON
		if f.Name == manifestFilename {
			rc, err := f.Open()
			if err != nil {
				return nil, fmt.Errorf("erro ao abrir %s: %w", manifestFilename, err)
			}

			var loaded TierList[T]
			err = json.NewDecoder(rc).Decode(&loaded)
			rc.Close()
			if err != nil {
				return nil, fmt.Errorf("erro ao decodificar %s: %w", manifestFilename, err)
			}
			tl = &loaded
			continue
		}

		// 2. Extrai imagens caso extractImagesDir tenha sido informado
		if extractImagesDir != "" && strings.HasPrefix(f.Name, "images/") && !f.FileInfo().IsDir() {
			// filepath.Base evita ataques de Zip Slip (caminhos com "../../")
			dest := filepath.Join(extractImagesDir, filepath.Base(f.Name))
			if err := extractZipEntry(f, dest); err != nil {
				return nil, fmt.Errorf("erro ao extrair imagem %s: %w", f.Name, err)
			}
		}
	}

	if tl == nil {
		return nil, fmt.Errorf("arquivo .tier inválido: %s não encontrado", manifestFilename)
	}

	return tl, nil
}

// --- funcs auxiliares privadas ---

func addFileToZip(zw *zip.Writer, diskPath, zipEntryPath string) error {
	srcFile, err := os.Open(diskPath)
	if err != nil {
		return err
	}
	defer srcFile.Close()

	// Normaliza separadores para "/" (padrão do formato ZIP em qualquer OS)
	zipEntryPath = filepath.ToSlash(zipEntryPath)

	entryWriter, err := zw.Create(zipEntryPath)
	if err != nil {
		return err
	}

	_, err = io.Copy(entryWriter, srcFile)
	return err
}

func extractZipEntry(f *zip.File, destPath string) error {
	if err := os.MkdirAll(filepath.Dir(destPath), 0o755); err != nil {
		return err
	}

	rc, err := f.Open()
	if err != nil {
		return err
	}
	defer rc.Close()

	outFile, err := os.Create(destPath)
	if err != nil {
		return err
	}
	defer outFile.Close()

	_, err = io.Copy(outFile, rc)
	return err
}

package main

import (
	"embed"
	"github.com/wailsapp/wails/v3/pkg/application"
	"log"
	"net/http"
	"strings"
)

//go:embed all:frontend/dist
var assets embed.FS

func main() {
	app := application.New(application.Options{
		Name:        "Goti - Go TierMaker",
		Description: "Criador de TierLists feito em Go",
		Services: []application.Service{
			application.NewService(NewTierListService()),
		},
		Assets: application.AssetOptions{
			Handler: application.AssetFileServerFS(assets),
			Middleware: func(next http.Handler) http.Handler {
				imgServer := http.StripPrefix("/images/", http.FileServer(http.Dir("./cache_images")))
				return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
					if strings.HasPrefix(r.URL.Path, "/images/") {
						imgServer.ServeHTTP(w, r)
						return
					}
					next.ServeHTTP(w, r)
				})
			},
		},
	})

	app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title:  "Goti - Go TierMaker",
		Width:  1200,
		Height: 800,
		URL:    "/",
	})

	if err := app.Run(); err != nil {
		log.Fatal(err)
	}

	// Roda o aplicativo
	err := app.Run()
	if err != nil {
		log.Fatal(err)
	}
}

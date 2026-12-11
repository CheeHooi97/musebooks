package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"

	"musebooks/config"
	"musebooks/database"
	"musebooks/handler"
	"musebooks/model"
	"musebooks/repository"
	"musebooks/router"
	service "musebooks/service"
	"musebooks/storage"
	"time"

	"github.com/labstack/echo/v4"
	echoMiddleware "github.com/labstack/echo/v4/middleware"
)

func main() {
	// Load config
	config.LoadConfig()

	db, err := database.Open(false, false)
	if err != nil {
		log.Fatal(err)
	}
	pool, _ := db.DB()
	defer pool.Close()
	if config.DBAutoMigrate && !config.DBSkipStartupMigrations {
		if err := database.Migrate(db); err != nil {
			log.Fatal("Failed to migrate database: ", err)
		}
		if err := database.SeedCatalog(db); err != nil {
			log.Fatal("Failed to seed catalog: ", err)
		}
	}
	if err := database.CheckCatalogSchema(db); err != nil {
		log.Fatal(err)
	}

	// Initialize repository
	repos := repository.InitializeRepository(db)

	// Initialize services
	services := service.InitializeService(repos)

	// Initialize message handler
	h := handler.NewHandler(services)
	h.Auth.ConfigureEmailVerification(service.NewResendEmailSender(config.ResendAPIKey, config.EmailFrom), config.EmailVerificationSecret)
	h.OAuth = handler.NewGoogleOAuth(config.GoogleClientID, config.GoogleClientSecret, config.GoogleRedirectURL)
	// Daily new-publication notifications. They stay off until the VAPID keys
	// are set and catalog-migrate has created the push tables.
	h.Push = service.NewPushService(db, service.PushConfig{PublicKey: config.VAPIDPublicKey, PrivateKey: config.VAPIDPrivateKey, Subject: config.VAPIDSubject})
	if !h.Push.Enabled() {
		log.Printf("[push] notifications off: VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are not set")
	} else if !db.Migrator().HasTable(&model.PushSubscription{}) || !db.Migrator().HasTable(&model.PushDigest{}) {
		log.Printf("[push] notifications off: run go run ./cmd/catalog-migrate -apply to create the push tables")
		h.Push = service.NewPushService(db, service.PushConfig{})
	} else {
		go h.Push.Run(context.Background())
	}

	mediaSigner, err := storage.NewMediaSigner(storage.MediaConfig{
		LegacyBaseURLs: []string{config.CloudflareR2PublicBaseURL},
		MediaBaseURL:   config.CloudflareR2MediaBaseURL,
		SigningSecret:  config.CloudflareR2MediaSigningSecret,
		Window:         config.CloudflareR2MediaURLWindow,
	})
	if err != nil {
		log.Fatal("Failed to configure Cloudflare R2 media: ", err)
	}
	if mediaSigner != nil {
		model.MediaURL = mediaSigner.URL
		h.Media.Signer = mediaSigner
		// The redirect checks each asset's display permission in the catalog.
		h.Media.DB = db
		h.Browse.ImageSigner = mediaSigner
	}

	// Setup API routes
	api := router.SetupRoutes(h, db)

	e := echo.New()
	e.Use(echoMiddleware.CORSWithConfig(echoMiddleware.CORSConfig{
		AllowOrigins:     corsOrigins(config.CORSOrigins),
		AllowHeaders:     []string{echo.HeaderOrigin, echo.HeaderContentType, echo.HeaderAccept, echo.HeaderAuthorization, "X-Scraper-Token"},
		AllowCredentials: true,
	}))
	e.HTTPErrorHandler = func(err error, c echo.Context) {
		if !c.Response().Committed {
			// Details stay in the server log, never in the response.
			c.Logger().Error(err)
			c.JSON(http.StatusInternalServerError, map[string]any{
				"error": map[string]any{
					"code":    "INTERNAL_ERROR",
					"message": "Internal error",
				},
			})
		}
	}

	e.Any("/*", func(c echo.Context) (err error) {
		req := c.Request()
		res := c.Response()
		api.ServeHTTP(res, req)
		return
	})
	listenAddr := config.HTTPAddr
	go func() {
		if err := e.Start(listenAddr); err != nil && err != http.ErrServerClosed {
			log.Fatalf("Failed to start server: %v", err)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, os.Interrupt, syscall.SIGTERM)
	<-quit

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err := e.Shutdown(ctx); err != nil {
		log.Fatalf("Server forced to shutdown: %v", err)
	}
}

// corsOrigins lists the explicitly trusted origins. Credentials are allowed,
// so a wildcard is dropped rather than letting any website send the session
// cookie.
func corsOrigins(configured string) []string {
	var origins []string
	for _, origin := range strings.Split(configured, ",") {
		origin = strings.TrimSpace(origin)
		if strings.Contains(origin, "*") {
			log.Printf("CORS_ALLOWED_ORIGINS: ignoring wildcard origin %q; list origins explicitly", origin)
			continue
		}
		if origin != "" {
			origins = append(origins, origin)
		}
	}
	return origins
}

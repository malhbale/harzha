package main

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"harzha.ru/api/internal/database"
	"harzha.ru/api/internal/httpapi"
)

func main() {
	host := os.Getenv("API_HOST")
	if host == "" {
		host = "127.0.0.1"
	}
	port := os.Getenv("API_PORT")
	if port == "" {
		port = "8080"
	}
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		slog.Error("DATABASE_URL is required")
		os.Exit(1)
	}
	startup, cancelStartup := context.WithTimeout(context.Background(), 20*time.Second)
	defer cancelStartup()
	pool, err := database.Open(startup, url)
	if err != nil {
		slog.Error("PostgreSQL connection failed; check DATABASE_URL and server status")
		os.Exit(1)
	}
	defer pool.Close()
	if err = database.Migrate(startup, pool); err != nil {
		slog.Error("migration failed", "error", err)
		os.Exit(1)
	}
	cancelStartup()
	server := &http.Server{
		Addr:              host + ":" + port,
		Handler:           httpapi.NewRouter(pool, os.Getenv("COOKIE_SECURE") == "true"),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	go func() {
		<-ctx.Done()
		timeout, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if err := server.Shutdown(timeout); err != nil {
			slog.Error("shutdown failed", "error", err)
		}
	}()
	slog.Info("Harzha API listening", "address", server.Addr)
	if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		slog.Error("server failed", "error", err)
		os.Exit(1)
	}
}

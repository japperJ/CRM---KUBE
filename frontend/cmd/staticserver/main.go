package main

import (
	"log"
	"net/http"
)

func main() {
	fs := http.FileServer(http.Dir("/dist"))
	http.Handle("/", fs)
	log.Println("Starting static server on :80")
	if err := http.ListenAndServe(":80", nil); err != nil {
		log.Fatalf("server failed: %v", err)
	}
}

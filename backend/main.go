package main

import (
	"encoding/json"
	"fmt"
	"io"
	"log"
	"math"
	"net/http"
	"os"

	"github.com/gorilla/mux"
	"github.com/rs/cors"
)

const (
	MinFrequency = 50.0 // Minimum acceptable frequency in Hz
	SampleRate   = 44100
)

type AudioAnalysisRequest struct {
	AudioData []float64 `json:"audioData"`
}

type AudioAnalysisResponse struct {
	Pass           bool    `json:"pass"`
	DominantFreq   float64 `json:"dominantFrequency"`
	AverageLevel   float64 `json:"averageLevel"`
	PeakLevel      float64 `json:"peakLevel"`
	SignalStrength float64 `json:"signalStrength"`
	Message        string  `json:"message"`
}

// Simple FFT-like frequency detection using zero-crossing rate
func analyzeAudioQuality(audioData []float64) AudioAnalysisResponse {
	if len(audioData) == 0 {
		return AudioAnalysisResponse{
			Pass:    false,
			Message: "No audio data provided",
		}
	}

	// Calculate average level
	var sum, peak float64
	for _, sample := range audioData {
		abs := math.Abs(sample)
		sum += abs
		if abs > peak {
			peak = abs
		}
	}
	avgLevel := sum / float64(len(audioData))

	// Estimate dominant frequency using zero-crossing rate
	crossings := 0
	for i := 1; i < len(audioData); i++ {
		if (audioData[i-1] >= 0 && audioData[i] < 0) || (audioData[i-1] < 0 && audioData[i] >= 0) {
			crossings++
		}
	}

	// Estimate frequency from zero crossings
	duration := float64(len(audioData)) / SampleRate
	dominantFreq := float64(crossings) / (2 * duration)

	// Calculate signal strength (RMS)
	var sumSquares float64
	for _, sample := range audioData {
		sumSquares += sample * sample
	}
	rms := math.Sqrt(sumSquares / float64(len(audioData)))
	signalStrength := rms * 100 // Convert to percentage-like metric

	// Determine if quality passes
	pass := dominantFreq >= MinFrequency && signalStrength > 1.0

	message := "Call quality meets Rain standards"
	if !pass {
		if dominantFreq < MinFrequency {
			message = fmt.Sprintf("Frequency too low (%.2f Hz < %.2f Hz required)", dominantFreq, MinFrequency)
		} else {
			message = "Signal strength too weak"
		}
	}

	return AudioAnalysisResponse{
		Pass:           pass,
		DominantFreq:   dominantFreq,
		AverageLevel:   avgLevel,
		PeakLevel:      peak,
		SignalStrength: signalStrength,
		Message:        message,
	}
}

func analyzeAudioHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	body, err := io.ReadAll(r.Body)
	if err != nil {
		http.Error(w, "Failed to read request body", http.StatusBadRequest)
		return
	}
	defer r.Body.Close()

	var req AudioAnalysisRequest
	if err := json.Unmarshal(body, &req); err != nil {
		http.Error(w, "Invalid JSON", http.StatusBadRequest)
		return
	}

	result := analyzeAudioQuality(req.AudioData)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(result)
}

func healthCheckHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]string{
		"status":  "healthy",
		"service": "Rain Call Quality Monitor",
	})
}

func main() {
	r := mux.NewRouter()

	r.HandleFunc("/api/health", healthCheckHandler).Methods("GET")
	r.HandleFunc("/api/analyze", analyzeAudioHandler).Methods("POST")

	// CORS middleware
	c := cors.New(cors.Options{
		AllowedOrigins:   []string{"http://localhost:3000", "http://localhost:5173"},
		AllowedMethods:   []string{"GET", "POST", "OPTIONS"},
		AllowedHeaders:   []string{"Content-Type"},
		AllowCredentials: true,
	})

	handler := c.Handler(r)

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	log.Printf("Rain Call Quality Server starting on port %s...", port)
	log.Printf("Minimum frequency requirement: %.2f Hz", MinFrequency)
	log.Fatal(http.ListenAndServe(":"+port, handler))
}

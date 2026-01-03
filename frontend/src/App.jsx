// src/App.jsx
import React, { useState, useRef, useEffect } from 'react';
import { Mic, MicOff, Phone, PhoneOff, Activity } from 'lucide-react';

export default function RainCallQualityMonitor() {
  const [isRecording, setIsRecording] = useState(false);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState(null);
  
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const audioContextRef = useRef(null);

  useEffect(() => {
    return () => {
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, []);

  const startRecording = async () => {
    try {
      setError(null);
      setAnalysisResult(null);
      
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaRecorderRef.current = new MediaRecorder(stream);
      audioChunksRef.current = [];

      mediaRecorderRef.current.ondataavailable = (event) => {
        audioChunksRef.current.push(event.data);
      };

      mediaRecorderRef.current.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/wav' });
        await analyzeAudio(audioBlob);
        stream.getTracks().forEach(track => track.stop());
      };

      mediaRecorderRef.current.start();
      setIsRecording(true);
    } catch (err) {
      setError('Microphone access denied. Please allow microphone access.');
      console.error('Error accessing microphone:', err);
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const analyzeAudio = async (audioBlob) => {
    setIsAnalyzing(true);
    
    try {
      const arrayBuffer = await audioBlob.arrayBuffer();
      audioContextRef.current = new (window.AudioContext || window.webkitAudioContext)();
      const audioBuffer = await audioContextRef.current.decodeAudioData(arrayBuffer);
      const audioData = audioBuffer.getChannelData(0);
      const audioArray = Array.from(audioData);

      const response = await fetch('http://localhost:8080/api/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ audioData: audioArray }),
      });

      if (!response.ok) {
        throw new Error('Analysis failed');
      }

      const result = await response.json();
      setAnalysisResult(result);
    } catch (err) {
      setError('Failed to analyze audio. Make sure the backend is running on port 8080.');
      console.error('Analysis error:', err);
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-8">
      <div className="max-w-4xl mx-auto">
        <div className="bg-white rounded-lg shadow-lg p-8 mb-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-3xl font-bold text-gray-800 mb-2">Rain Call Quality Monitor</h1>
              <p className="text-gray-600">Professional Audio Analysis System</p>
            </div>
            <Activity className="w-12 h-12 text-indigo-600" />
          </div>
          <div className="bg-indigo-50 border-l-4 border-indigo-600 p-4 rounded">
            <p className="text-sm text-indigo-900">
              <strong>Quality Standard:</strong> Minimum 50 Hz frequency required for Rain call quality certification
            </p>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-lg p-8 mb-6">
          <h2 className="text-xl font-semibold text-gray-800 mb-6">Audio Recording</h2>
          
          <div className="flex flex-col items-center gap-6">
            <div className="relative">
              <button
                onClick={isRecording ? stopRecording : startRecording}
                disabled={isAnalyzing}
                className={`w-32 h-32 rounded-full flex items-center justify-center transition-all duration-300 shadow-xl ${
                  isRecording
                    ? 'bg-red-500 hover:bg-red-600 animate-pulse'
                    : 'bg-indigo-600 hover:bg-indigo-700'
                } ${isAnalyzing ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                {isRecording ? (
                  <MicOff className="w-16 h-16 text-white" />
                ) : (
                  <Mic className="w-16 h-16 text-white" />
                )}
              </button>
              {isRecording && (
                <div className="absolute -inset-2 border-4 border-red-500 rounded-full animate-ping opacity-75"></div>
              )}
            </div>
            
            <div className="text-center">
              <p className="text-lg font-medium text-gray-800">
                {isRecording ? 'Recording in progress...' : isAnalyzing ? 'Analyzing...' : 'Click to start recording'}
              </p>
              <p className="text-sm text-gray-600 mt-2">
                {isRecording ? 'Click again to stop and analyze' : 'Speak clearly for 3-5 seconds'}
              </p>
            </div>
          </div>
        </div>

        {error && (
          <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-lg mb-6">
            <p className="text-red-800">{error}</p>
          </div>
        )}

        {analysisResult && (
          <div className="bg-white rounded-lg shadow-lg p-8">
            <h2 className="text-xl font-semibold text-gray-800 mb-6">Analysis Results</h2>
            
            <div className={`rounded-lg p-6 mb-6 ${
              analysisResult.pass ? 'bg-green-50 border-2 border-green-500' : 'bg-red-50 border-2 border-red-500'
            }`}>
              <div className="flex items-center gap-4">
                {analysisResult.pass ? (
                  <Phone className="w-12 h-12 text-green-600" />
                ) : (
                  <PhoneOff className="w-12 h-12 text-red-600" />
                )}
                <div>
                  <h3 className={`text-2xl font-bold ${analysisResult.pass ? 'text-green-800' : 'text-red-800'}`}>
                    {analysisResult.pass ? 'PASS' : 'FAIL'}
                  </h3>
                  <p className={`text-sm ${analysisResult.pass ? 'text-green-700' : 'text-red-700'}`}>
                    {analysisResult.message}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <MetricCard
                label="Dominant Frequency"
                value={`${analysisResult.dominantFrequency.toFixed(2)} Hz`}
                status={analysisResult.dominantFrequency >= 50 ? 'good' : 'bad'}
                threshold="≥ 50 Hz required"
              />
              <MetricCard
                label="Signal Strength"
                value={`${analysisResult.signalStrength.toFixed(2)}%`}
                status={analysisResult.signalStrength > 1 ? 'good' : 'bad'}
                threshold="> 1% required"
              />
              <MetricCard
                label="Average Level"
                value={analysisResult.averageLevel.toFixed(4)}
                status="neutral"
              />
              <MetricCard
                label="Peak Level"
                value={analysisResult.peakLevel.toFixed(4)}
                status="neutral"
              />
            </div>
          </div>
        )}

        <div className="mt-6 bg-white rounded-lg shadow-lg p-6">
          <h3 className="font-semibold text-gray-800 mb-3">How to Use</h3>
          <ol className="list-decimal list-inside space-y-2 text-gray-700 text-sm">
            <li>Click the microphone button to start recording</li>
            <li>Speak clearly or make sound for 3-5 seconds</li>
            <li>Click the button again to stop and analyze</li>
            <li>Review the quality metrics and pass/fail status</li>
          </ol>
        </div>
      </div>
    </div>
  );
}

function MetricCard({ label, value, status, threshold }) {
  const statusColors = {
    good: 'border-green-500 bg-green-50',
    bad: 'border-red-500 bg-red-50',
    neutral: 'border-gray-300 bg-gray-50'
  };

  return (
    <div className={`border-2 rounded-lg p-4 ${statusColors[status] || statusColors.neutral}`}>
      <p className="text-sm text-gray-600 mb-1">{label}</p>
      <p className="text-2xl font-bold text-gray-800">{value}</p>
      {threshold && (
        <p className="text-xs text-gray-500 mt-1">{threshold}</p>
      )}
    </div>
  );
}
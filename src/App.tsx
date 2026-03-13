/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  MapPin, 
  Bell, 
  BellOff, 
  Navigation, 
  Search, 
  Settings, 
  AlertTriangle,
  CheckCircle2,
  Clock,
  Volume2,
  VolumeX,
  ChevronRight,
  LocateFixed
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI } from "@google/genai";
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Destination, Location, AlarmSettings } from './types';

// Utility for tailwind classes
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Haversine formula to calculate distance between two points in km
function calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371; // Radius of the earth in km
  const dLat = deg2rad(lat2 - lat1);
  const dLon = deg2rad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const d = R * c; // Distance in km
  return d;
}

function deg2rad(deg: number): number {
  return deg * (Math.PI / 180);
}

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export default function App() {
  const [currentLocation, setCurrentLocation] = useState<Location | null>(null);
  const [destination, setDestination] = useState<Destination | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [settings, setSettings] = useState<AlarmSettings>({ radiusKm: 2, isActive: false });
  const [distanceToTarget, setDistanceToTarget] = useState<number | null>(null);
  const [isAlarming, setIsAlarming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [permissionStatus, setPermissionStatus] = useState<PermissionState | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const watchId = useRef<number | null>(null);

  // Initialize audio
  useEffect(() => {
    audioRef.current = new Audio('https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3');
    audioRef.current.loop = true;
    
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  // Handle Geolocation
  useEffect(() => {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by your browser");
      return;
    }

    const handleSuccess = (position: GeolocationPosition) => {
      const { latitude, longitude } = position.coords;
      setCurrentLocation({ lat: latitude, lng: longitude });
      setError(null);
    };

    const handleError = (error: GeolocationPositionError) => {
      console.error("Geolocation error:", error);
      setError("Please enable location access to use this app.");
    };

    watchId.current = navigator.geolocation.watchPosition(handleSuccess, handleError, {
      enableHighAccuracy: true,
      maximumAge: 10000,
      timeout: 5000,
    });

    return () => {
      if (watchId.current !== null) {
        navigator.geolocation.clearWatch(watchId.current);
      }
    };
  }, []);

  // Check distance and trigger alarm
  useEffect(() => {
    if (currentLocation && destination && settings.isActive) {
      const dist = calculateDistance(
        currentLocation.lat,
        currentLocation.lng,
        destination.location.lat,
        destination.location.lng
      );
      setDistanceToTarget(dist);

      if (dist <= settings.radiusKm && !isAlarming) {
        triggerAlarm();
      }
    } else {
      setDistanceToTarget(null);
    }
  }, [currentLocation, destination, settings.isActive, isAlarming]);

  const triggerAlarm = () => {
    setIsAlarming(true);
    if (audioRef.current) {
      audioRef.current.play().catch(e => console.error("Audio play failed:", e));
    }
    if ('vibrate' in navigator) {
      navigator.vibrate([500, 200, 500, 200, 500]);
    }
  };

  const stopAlarm = () => {
    setIsAlarming(false);
    setSettings(prev => ({ ...prev, isActive: false }));
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if ('vibrate' in navigator) {
      navigator.vibrate(0);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setIsSearching(true);
    setError(null);

    try {
      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: `Find the location coordinates for: "${searchQuery}". Return ONLY a JSON object with name, address, lat, and lng.`,
        config: {
          tools: [{ googleMaps: {} }],
          responseMimeType: "application/json"
        }
      });

      const result = JSON.parse(response.text);
      if (result.lat && result.lng) {
        setDestination({
          name: result.name || searchQuery,
          address: result.address || "",
          location: { lat: result.lat, lng: result.lng }
        });
        setSearchQuery('');
      } else {
        setError("Could not find that location. Please try being more specific.");
      }
    } catch (err) {
      console.error("Search error:", err);
      setError("Failed to search for location. Please try again.");
    } finally {
      setIsSearching(false);
    }
  };

  const toggleAlarmActive = () => {
    if (!destination) {
      setError("Please set a destination first.");
      return;
    }
    setSettings(prev => ({ ...prev, isActive: !prev.isActive }));
  };

  return (
    <div className="min-h-screen flex flex-col max-w-md mx-auto bg-slate-50 relative overflow-hidden">
      {/* Header */}
      <header className="p-6 pt-12 bg-white border-b border-slate-100">
        <div className="flex items-center justify-between mb-2">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">SafeArrival</h1>
          <div className="flex gap-2">
            <button 
              onClick={() => setError(null)}
              className="p-2 rounded-full hover:bg-slate-100 transition-colors"
            >
              <Settings className="w-5 h-5 text-slate-500" />
            </button>
          </div>
        </div>
        <p className="text-slate-500 text-sm">Travel with peace of mind. We'll wake you up.</p>
      </header>

      <main className="flex-1 p-6 space-y-6 overflow-y-auto pb-32">
        {/* Error Message */}
        <AnimatePresence>
          {error && (
            <motion.div 
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="p-4 bg-red-50 border border-red-100 rounded-2xl flex items-start gap-3"
            >
              <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-sm font-medium text-red-800">{error}</p>
                <button 
                  onClick={() => setError(null)}
                  className="text-xs text-red-600 font-semibold mt-1 underline"
                >
                  Dismiss
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Search Section */}
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Set Destination</h2>
          <form onSubmit={handleSearch} className="relative">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Where are you going?"
              className="w-full pl-12 pr-4 py-4 bg-white border border-slate-200 rounded-2xl shadow-sm focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 outline-none transition-all"
            />
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            {isSearching && (
              <div className="absolute right-4 top-1/2 -translate-y-1/2">
                <div className="w-5 h-5 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
              </div>
            )}
          </form>
        </section>

        {/* Destination Card */}
        <AnimatePresence mode="wait">
          {destination ? (
            <motion.div 
              key="dest-card"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="glass-card rounded-3xl p-6 space-y-4"
            >
              <div className="flex items-start justify-between">
                <div className="flex gap-4">
                  <div className="w-12 h-12 bg-emerald-100 rounded-2xl flex items-center justify-center shrink-0">
                    <MapPin className="w-6 h-6 text-emerald-600" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-lg leading-tight">{destination.name}</h3>
                    <p className="text-slate-500 text-sm line-clamp-1">{destination.address}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setDestination(null)}
                  className="text-xs font-semibold text-slate-400 hover:text-red-500 transition-colors"
                >
                  Clear
                </button>
              </div>

              <div className="grid grid-cols-2 gap-4 pt-2">
                <div className="bg-slate-50 p-4 rounded-2xl">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Distance</p>
                  <p className="text-2xl font-mono font-bold text-slate-900">
                    {distanceToTarget !== null ? distanceToTarget.toFixed(1) : '--'}
                    <span className="text-sm ml-1">km</span>
                  </p>
                </div>
                <div className="bg-slate-50 p-4 rounded-2xl">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Status</p>
                  <div className="flex items-center gap-2">
                    <div className={cn(
                      "w-2 h-2 rounded-full animate-pulse",
                      settings.isActive ? "bg-emerald-500" : "bg-slate-300"
                    )} />
                    <p className="text-sm font-bold text-slate-700">
                      {settings.isActive ? "Monitoring" : "Idle"}
                    </p>
                  </div>
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div 
              key="no-dest"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="border-2 border-dashed border-slate-200 rounded-3xl p-12 flex flex-col items-center justify-center text-center space-y-4"
            >
              <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center">
                <Navigation className="w-8 h-8 text-slate-300" />
              </div>
              <p className="text-slate-400 font-medium">Search for a destination to start</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Settings Section */}
        <section className="space-y-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Alarm Settings</h2>
          <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-indigo-50 rounded-xl flex items-center justify-center">
                  <Clock className="w-5 h-5 text-indigo-600" />
                </div>
                <div>
                  <p className="font-bold text-slate-900">Wake up radius</p>
                  <p className="text-xs text-slate-500">Notify me before reaching</p>
                </div>
              </div>
              <div className="flex items-center gap-3 bg-slate-50 p-1 rounded-xl border border-slate-100">
                {[1, 2, 5].map((r) => (
                  <button
                    key={r}
                    onClick={() => setSettings(prev => ({ ...prev, radiusKm: r }))}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-xs font-bold transition-all",
                      settings.radiusKm === r 
                        ? "bg-white text-indigo-600 shadow-sm" 
                        : "text-slate-400 hover:text-slate-600"
                    )}
                  >
                    {r}km
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Current Location Mini-Card */}
        <div className="flex items-center justify-between px-4 py-3 bg-slate-100/50 rounded-2xl">
          <div className="flex items-center gap-3">
            <LocateFixed className="w-4 h-4 text-slate-400" />
            <p className="text-xs font-medium text-slate-500">
              {currentLocation 
                ? `Location: ${currentLocation.lat.toFixed(4)}, ${currentLocation.lng.toFixed(4)}` 
                : "Waiting for GPS..."}
            </p>
          </div>
          {currentLocation && (
            <div className="w-2 h-2 bg-emerald-500 rounded-full shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
          )}
        </div>
      </main>

      {/* Action Button */}
      <footer className="fixed bottom-0 left-0 right-0 p-6 max-w-md mx-auto pointer-events-none">
        <div className="pointer-events-auto">
          <button
            onClick={toggleAlarmActive}
            disabled={!destination}
            className={cn(
              "w-full py-5 rounded-3xl font-bold text-lg shadow-xl transition-all flex items-center justify-center gap-3 active:scale-95 disabled:opacity-50 disabled:grayscale",
              settings.isActive 
                ? "bg-red-500 text-white hover:bg-red-600" 
                : "bg-emerald-500 text-white hover:bg-emerald-600"
            )}
          >
            {settings.isActive ? (
              <>
                <BellOff className="w-6 h-6" />
                Stop Monitoring
              </>
            ) : (
              <>
                <Bell className="w-6 h-6" />
                Start Alarm
              </>
            )}
          </button>
        </div>
      </footer>

      {/* Alarm Overlay */}
      <AnimatePresence>
        {isAlarming && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-red-600 flex flex-col items-center justify-center p-8 text-center"
          >
            <motion.div
              animate={{ 
                scale: [1, 1.2, 1],
                rotate: [0, -10, 10, -10, 10, 0]
              }}
              transition={{ repeat: Infinity, duration: 0.5 }}
              className="w-32 h-32 bg-white rounded-full flex items-center justify-center mb-8 shadow-2xl"
            >
              <Bell className="w-16 h-16 text-red-600" />
            </motion.div>
            
            <h2 className="text-4xl font-black text-white mb-4 uppercase tracking-tighter">Wake Up!</h2>
            <p className="text-red-100 text-xl font-medium mb-12">
              You are within {settings.radiusKm}km of <br/>
              <span className="text-white font-bold underline">{destination?.name}</span>
            </p>

            <button
              onClick={stopAlarm}
              className="w-full py-6 bg-white text-red-600 rounded-3xl font-black text-2xl shadow-2xl active:scale-95 transition-transform"
            >
              I'M AWAKE
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

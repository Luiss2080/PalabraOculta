import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useGameEngine, HINT_COST } from './hooks/useGameEngine';
import { useSoundEffects } from './hooks/useSoundEffects';
import HangmanFigure from './components/HangmanFigure';
import Keyboard from './components/Keyboard';
import Header from './components/Header';
import SettingsModal from './components/modals/SettingsModal';
import StatsModal from './components/modals/StatsModal';
import ManualModal from './components/modals/ManualModal';
import ShopModal from './components/modals/ShopModal';
import ChallengeModal from './components/modals/ChallengeModal';
import ToastNotification from './components/ToastNotification';
import ParticlesBackground from './components/ParticlesBackground';
import { getAvailableCategories } from './data/dictionary';
import Confetti from 'react-confetti';
import Tilt from 'react-parallax-tilt';
import { Lightbulb } from 'lucide-react';
import './App.css';

function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem('ahorcado_theme') || 'light');
  const [difficulty, setDifficulty] = useState(() => localStorage.getItem('ahorcado_difficulty') || 'normal');
  const [volume, setVolume] = useState(() => parseFloat(localStorage.getItem('ahorcado_volume') || '0.5'));
  const [useTimer, setUseTimer] = useState(() => localStorage.getItem('ahorcado_timer') === 'true');
  const [accentColor, setAccentColor] = useState(() => localStorage.getItem('ahorcado_accent') || '#3e8ed0');
  
  const [profile, setProfile] = useState(() => {
    const p = localStorage.getItem('ahorcado_profile');
    return p ? JSON.parse(p) : { avatar: '🤖', name: 'Jugador 1' };
  });
  
  const [isSettingsOpen, setSettingsOpen] = useState(false);
  const [isStatsOpen, setStatsOpen] = useState(false);
  const [isManualOpen, setManualOpen] = useState(false);
  const [isShopOpen, setShopOpen] = useState(false);
  const [isChallengeOpen, setChallengeOpen] = useState(false);
  
  const [windowSize, setWindowSize] = useState({ width: window.innerWidth, height: window.innerHeight });
  // Derived once, synchronously, from the URL's `reto` param (if any) using
  // a lazy initializer instead of an effect: the value is already knowable
  // during the very first render, so there's no need to render once without
  // it and then trigger a second render just to set it (oxlint's
  // react/set-state-in-effect flags that pattern).
  const [challengeWord, setChallengeWord] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const reto = params.get('reto');
    if (!reto) return null;
    try {
      const decoded = atob(reto);
      return decoded && decoded.length > 0 ? decoded : null;
    } catch {
      console.error('Reto inválido');
      return null;
    }
  });

  const [toasts, setToasts] = useState([]);

  const { playClick, playCorrect, playWrong, playWin, playLose } = useSoundEffects(volume);

  const {
    word,
    category,
    guessedLetters,
    mistakes,
    status,
    stats,
    timeLeft,
    lastAction,
    newAchieved,
    setNewAchieved,
    startNewGame,
    guess,
    revealHint,
    maxMistakes,
    purchaseUnlock,
    hardReset
  } = useGameEngine(difficulty, useTimer);

  const addToast = useCallback((message) => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, message }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4000);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  // Handle new achievements
  useEffect(() => {
    if (newAchieved.length > 0) {
      newAchieved.forEach(achName => addToast(achName));
      setNewAchieved([]);
      playWin();
    }
  }, [newAchieved, addToast, playWin, setNewAchieved]);

  // Check URL for challenges. The word is user-supplied and travels through
  // a public link, so it's validated before use: `atob` throws on malformed
  // Base64 (tampered/truncated links), and even once decoded, the result
  // could contain digits, symbols or an unreasonable length (a manually
  // crafted URL bypasses ChallengeModal's own [A-Za-zÑñ] input filter). An
  // unplayable word (e.g. containing characters no key on the keyboard can
  // ever match) would otherwise make the challenge impossible to win.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reto = params.get('reto');
    if (!reto) return;

    try {
      const decoded = atob(reto).toUpperCase().trim();
      const isValidWord = /^[A-ZÑ]{2,20}$/.test(decoded);
      if (isValidWord) {
        setChallengeWord(decoded);
        return;
      }
    } catch {
      // fall through to the invalid-link handling below
    }

    addToast('El enlace de reto no es válido. Se inició una partida aleatoria.');
    // Drop the bad query param so it doesn't keep re-triggering the toast.
    window.history.replaceState({}, '', window.location.pathname);
  }, [addToast]);

  // Initialize game on first load
  useEffect(() => {
    if (status === 'idle') {
      startNewGame(null, challengeWord);
    }
  }, [status, startNewGame, challengeWord]);

  // Sound effects listener
  useEffect(() => {
    if (lastAction === 'correct') playCorrect();
    else if (lastAction === 'wrong') playWrong();
    else if (lastAction === 'win') playWin();
    else if (lastAction === 'lose') playLose();
  }, [lastAction, playCorrect, playWrong, playWin, playLose]);

  useEffect(() => {
    const handleResize = () => setWindowSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.style.setProperty('--primary-color', accentColor);
    localStorage.setItem('ahorcado_theme', theme);
    localStorage.setItem('ahorcado_accent', accentColor);
  }, [theme, accentColor]);

  useEffect(() => {
    localStorage.setItem('ahorcado_difficulty', difficulty);
    localStorage.setItem('ahorcado_volume', volume);
    localStorage.setItem('ahorcado_timer', useTimer);
    localStorage.setItem('ahorcado_profile', JSON.stringify(profile));
  }, [difficulty, volume, useTimer, profile]);

  const handleGuess = (letter) => {
    playClick();
    guess(letter);
  };

  // Human-readable status announced to screen-reader users via an aria-live region.
  // Covers correct/incorrect guesses, remaining lives, and win/loss so non-visual
  // players get the same feedback sighted players get from the hangman figure and word.
  const liveMessage = useMemo(() => {
    if (status === 'won') return `¡Ganaste! La palabra era ${word}.`;
    if (status === 'lost') return `Perdiste. La palabra era ${word}.`;
    const remaining = maxMistakes - mistakes;
    if (lastAction === 'correct') return `Letra correcta. Te quedan ${remaining} intentos.`;
    if (lastAction === 'wrong') return `Letra incorrecta. Te quedan ${remaining} intentos.`;
    return '';
  }, [status, lastAction, word, mistakes, maxMistakes]);
  
  const handlePurchase = (item) => {
    playWin();
    purchaseUnlock(item.id, item.price);
  };

  const renderWord = () => {
    return word.split('').map((letter, i) => (
      <span key={i} className={`word-letter ${guessedLetters.has(letter) || status === 'lost' ? 'visible' : ''}`}>
        {guessedLetters.has(letter) || status === 'lost' ? letter : '_'}
      </span>
    ));
  };

  return (
    <>
      <ParticlesBackground theme={theme} accentColor={accentColor} />
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveMessage}
      </div>
      <ToastNotification toasts={toasts} removeToast={removeToast} />
      {status === 'won' && <Confetti width={windowSize.width} height={windowSize.height} recycle={false} numberOfPieces={500} colors={[accentColor, '#fcd34d', '#ffffff']} />}
      
      <Tilt 
        tiltMaxAngleX={3} 
        tiltMaxAngleY={3} 
        glareEnable={true} 
        glareMaxOpacity={0.1} 
        glarePosition="all"
        scale={1.01}
        transitionSpeed={2500}
        className="parallax-container"
      >
        <div className="glass-panel" style={{ width: '100%', maxWidth: '600px' }}>
          <Header 
            onOpenSettings={() => { playClick(); setSettingsOpen(true); }}
            onOpenStats={() => { playClick(); setStatsOpen(true); }}
            onOpenManual={() => { playClick(); setManualOpen(true); }}
            onOpenShop={() => { playClick(); setShopOpen(true); }}
            onOpenChallenge={() => { playClick(); setChallengeOpen(true); }}
          />

          <div className="profile-header">
            <span className="profile-avatar">{profile.avatar}</span>
            <div>
              <h1>{profile.name}</h1>
              <span className="profile-streak">Nivel de Racha: {stats.streak} 🔥</span>
            </div>
          </div>
          
          {status !== 'idle' && (
            <>
              <div className="game-info">
                <p>Categoría: <strong>{category}</strong></p>
                <div style={{ display: 'flex', justifyContent: 'center', gap: '2rem' }}>
                  <p>Intentos: <strong style={{ color: mistakes >= maxMistakes - 1 ? 'var(--danger-color)' : 'inherit' }}>{maxMistakes - mistakes}</strong></p>
                  {useTimer && (
                    <p>Tiempo: <strong style={{ color: timeLeft <= 10 ? 'var(--danger-color)' : 'inherit' }}>{timeLeft}s</strong></p>
                  )}
                </div>
              </div>

              <HangmanFigure mistakes={mistakes} />

              <div className={`word-container ${status === 'lost' ? 'animate-shake' : ''}`}>
                {renderWord()}
              </div>
              
              {status === 'playing' && (
                <div className="hint-button-row">
                  <button
                    className={`hint-button ${stats.coins >= HINT_COST ? 'affordable' : ''}`}
                    onClick={() => { playClick(); revealHint(); }}
                    disabled={stats.coins < HINT_COST}
                    title={`Revelar una letra por ${HINT_COST} monedas`}
                  >
                    <Lightbulb size={18} /> Pista (-{HINT_COST} 💰)
                  </button>
                </div>
              )}

              <Keyboard 
                guessedLetters={guessedLetters} 
                word={word} 
                onGuess={handleGuess} 
                status={status} 
              />

              {(status === 'won' || status === 'lost') && (
                <div className={`result-modal animate-pop-in ${status}`}>
                  <h2>{status === 'won' ? '🎉 ¡Ganaste!' : '💀 Perdiste'}</h2>
                  {status === 'lost' && <p>La palabra era: <strong>{word}</strong></p>}
                  
                  <div className="category-selector">
                    <p>{challengeWord ? 'Vuelve a jugar o elige una categoría:' : 'Elige la siguiente categoría:'}</p>
                    <div className="cat-buttons" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', justifyContent: 'center' }}>
                      <button onClick={() => { playClick(); window.history.replaceState({}, '', '/'); setChallengeWord(null); startNewGame(null, null, true); }} style={{ background: 'var(--warning-color)', color: '#333' }}>🌟 Reto Diario</button>
                      <button onClick={() => { playClick(); window.history.replaceState({}, '', '/'); setChallengeWord(null); startNewGame(); }}>Aleatoria</button>
                      {getAvailableCategories().map(cat => (
                        <button key={cat} onClick={() => { playClick(); window.history.replaceState({}, '', '/'); setChallengeWord(null); startNewGame(cat); }}>{cat}</button>
                      ))}
                      {stats.unlocks.includes('cat_movies') && <button onClick={() => { playClick(); window.history.replaceState({}, '', '/'); setChallengeWord(null); startNewGame('Películas'); }}>Películas 🎬</button>}
                      {stats.unlocks.includes('cat_games') && <button onClick={() => { playClick(); window.history.replaceState({}, '', '/'); setChallengeWord(null); startNewGame('Videojuegos'); }}>Videojuegos 🎮</button>}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </Tilt>

      <SettingsModal 
        isOpen={isSettingsOpen} 
        onClose={() => { playClick(); setSettingsOpen(false); }} 
        theme={theme}
        setTheme={setTheme}
        difficulty={difficulty}
        setDifficulty={setDifficulty}
        volume={volume}
        setVolume={setVolume}
        useTimer={useTimer}
        setUseTimer={setUseTimer}
        accentColor={accentColor}
        setAccentColor={setAccentColor}
        profile={profile}
        setProfile={setProfile}
        onHardReset={hardReset}
      />
      <StatsModal 
        isOpen={isStatsOpen} 
        onClose={() => { playClick(); setStatsOpen(false); }} 
        stats={stats}
      />
      <ManualModal 
        isOpen={isManualOpen} 
        onClose={() => { playClick(); setManualOpen(false); }} 
      />
      <ShopModal
        isOpen={isShopOpen}
        onClose={() => { playClick(); setShopOpen(false); }}
        coins={stats.coins || 0}
        unlocks={stats.unlocks || []}
        onPurchase={handlePurchase}
      />
      <ChallengeModal
        isOpen={isChallengeOpen}
        onClose={() => { playClick(); setChallengeOpen(false); }}
      />
    </>
  );
}

export default App;

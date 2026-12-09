import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { StatusModal } from './components/StatusModal';
import { TitleScreen } from './components/TitleScreen';
import { DEFAULT_LOBBY_CONFIG, type NetworkUiState, SectorZeroEngine } from './game/engine';
import {
  applyRunReward,
  isClassUnlocked,
  loadProgression,
  purchaseCharacterClass,
} from './game/progression';
import type { CharacterClassId, HudSnapshot, LobbyConfig, ProgressionData, WeaponId } from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SectorZeroEngine | null>(null);
  const rewardedRunRef = useRef<string | null>(null);

  const [progression, setProgression] = useState<ProgressionData>(() => loadProgression());
  const [lobby, setLobby] = useState<LobbyConfig>(() => ({ ...DEFAULT_LOBBY_CONFIG }));
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [muted, setMuted] = useState(false);
  const [shopNotice, setShopNotice] = useState<string | null>(null);
  const [network, setNetwork] = useState<NetworkUiState>({
    status: 'Offline / Local Squad',
    roomCode: '',
    peerCount: 0,
    members: [],
  });

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new SectorZeroEngine(
      el,
      'title',
      (snapshot) => {
        setHud(snapshot);
      },
      (net) => {
        setNetwork(net);
      },
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Automatically credit persistent localStorage bank once per finished run!
  useEffect(() => {
    if (!hud?.stats || (hud.phase !== 'victory' && hud.phase !== 'defeat')) {
      if (hud?.phase === 'playing' || hud?.phase === 'title') {
        rewardedRunRef.current = null;
      }
      return;
    }
    const runKey = `${hud.stats.mapSeed}-${hud.stats.stage}-${Math.round(hud.stats.survivalTime * 10)}-${hud.phase}`;
    if (rewardedRunRef.current === runKey) return;
    rewardedRunRef.current = runKey;

    setProgression((prev) =>
      applyRunReward(
        prev,
        hud.stats!.credits.totalEarned,
        hud.phase === 'victory' ? hud.stats!.stage : null,
      ),
    );
  }, [hud]);

  const handleUpdateLobby = useCallback(
    (partial: Partial<LobbyConfig>) => {
      if (partial.classId && !isClassUnlocked(progression, partial.classId)) {
        return;
      }
      setLobby((prev) => {
        const next = { ...prev, ...partial };
        engineRef.current?.updateLobbyConfig(next);
        return next;
      });
    },
    [progression],
  );

  const handlePurchaseClass = useCallback(
    (classId: CharacterClassId) => {
      const res = purchaseCharacterClass(progression, classId);
      if (res.ok) {
        setProgression(res.next);
        setShopNotice(`UNLOCKED ${classId.toUpperCase()}!`);
        setLobby((prev) => {
          const next = { ...prev, classId };
          engineRef.current?.updateLobbyConfig(next);
          return next;
        });
      } else if (res.reason) {
        setShopNotice(res.reason);
      }
      window.setTimeout(() => setShopNotice(null), 2600);
    },
    [progression],
  );

  const handleRerollSeed = useCallback(() => {
    const nextSeed = engineRef.current?.rerollSeed();
    if (nextSeed) {
      setLobby((prev) => ({ ...prev, seed: nextSeed }));
    }
  }, []);

  const handleStart = useCallback(() => {
    engineRef.current?.startGame(false);
  }, []);

  const handleRestart = useCallback(() => {
    engineRef.current?.startGame(true, lobby.stage);
  }, [lobby.stage]);

  const handleNextStage = useCallback(() => {
    const nextStage = (hud?.stage ?? lobby.stage) + 1;
    setLobby((prev) => ({ ...prev, stage: nextStage }));
    engineRef.current?.startGame(true, nextStage);
  }, [hud?.stage, lobby.stage]);

  const handleReturnTitle = useCallback(() => {
    engineRef.current?.returnToTitle();
  }, []);

  const handleToggleMute = useCallback(() => {
    const next = engineRef.current?.toggleMute();
    if (typeof next === 'boolean') setMuted(next);
  }, []);

  const handleSelectWeapon = useCallback((w: WeaponId) => {
    engineRef.current?.selectWeapon(w);
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#06080c]">
      {/* Full-Viewport Live 3D WebGL World */}
      <div ref={mountRef} className="w-full h-full" />

      {hud?.phase === 'title' && (
        <TitleScreen
          lobby={lobby}
          progression={progression}
          network={network}
          shopNotice={shopNotice}
          onUpdateLobby={handleUpdateLobby}
          onPurchaseClass={handlePurchaseClass}
          onRerollSeed={handleRerollSeed}
          onHostRoom={() => engineRef.current?.hostRoom()}
          onJoinRoom={(code) => engineRef.current?.joinRoom(code)}
          onLeaveRoom={() => engineRef.current?.leaveRoom()}
          onStart={handleStart}
        />
      )}

      {hud && (hud.phase === 'playing' || hud.phase === 'extracting') && (
        <GameHud
          hud={hud}
          muted={muted}
          onToggleMute={handleToggleMute}
          onPause={() => engineRef.current?.pauseGame()}
          onSelectWeapon={handleSelectWeapon}
          onTriggerSkill={() => engineRef.current?.triggerSkill()}
          onToggleFlashlight={() => engineRef.current?.toggleFlashlight()}
        />
      )}

      {hud && (hud.phase === 'paused' || hud.phase === 'victory' || hud.phase === 'defeat') && (
        <StatusModal
          hud={hud}
          progression={progression}
          onResume={() => engineRef.current?.resumeGame()}
          onRestart={handleRestart}
          onNextStage={handleNextStage}
          onReturnTitle={handleReturnTitle}
        />
      )}
    </main>
  );
}

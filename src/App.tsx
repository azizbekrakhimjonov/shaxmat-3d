import { useEffect, useRef, useState } from 'react';
import { initWizardChess } from './wizardChessEngine.js';

export default function App() {
  const initializedRef = useRef(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    initWizardChess();
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileSheetOpen(false);
      }
    };
    const handleResize = () => {
      if (window.innerWidth > 768) {
        setMobileSheetOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  const handleRestoreUI = () => {
    const win = window as unknown as { wizardChess?: { toggleUI?: (force?: boolean) => void } };
    if (win.wizardChess?.toggleUI) {
      win.wizardChess.toggleUI(false);
    } else {
      document.body.classList.remove('cinematic-ui-hidden');
      const btnHide = document.getElementById('btn-hide-ui');
      if (btnHide) btnHide.textContent = 'Hide UI [H]';
    }
  };

  return (
    <>
      <div id="loading-overlay">
        <div className="loader-title">MK CHESS</div>
        <div className="loader-bar-wrap">
          <div className="loader-bar" id="loader-bar"></div>
        </div>
        <div id="loader-text">Summoning Sanctum Architecture &amp; Sculpted Pieces...</div>
      </div>

      <div id="canvas-container"></div>

      <button
        type="button"
        className="hud-btn mobile-only-restore-ui"
        id="btn-mobile-show-ui"
        onClick={handleRestoreUI}
        title="Show HUD Controls"
      >
        Show UI
      </button>

      <div id="hud-top">
        <div className="hud-group" id="hud-left">
          <div className="brand-pill">
            <span className="brand-title">MK CHESS</span>
          </div>
          <div className="status-pill" id="status-pill">
            <span className="turn-dot" id="turn-dot"></span>
            <span id="turn-text">White to Move</span>
            <span className="mode-badge" id="mode-badge">Playing as White</span>
          </div>
          <button
            type="button"
            className="room-pill"
            id="room-pill"
            style={{ display: 'none' }}
            title="Open Online Match Room Details"
          >
            <span className="room-pill-code" id="hud-room-code">----</span>
            <span className="room-pill-sep">•</span>
            <span className="room-pill-status" id="hud-room-status">Connecting</span>
          </button>
        </div>

        <button
          type="button"
          className={`hud-btn mobile-controls-trigger ${mobileSheetOpen ? 'active' : ''}`}
          id="btn-mobile-controls"
          aria-expanded={mobileSheetOpen}
          aria-controls="hud-right"
          onClick={() => setMobileSheetOpen((prev) => !prev)}
        >
          {mobileSheetOpen ? 'Close' : 'Controls'}
        </button>

        <div
          className={`mobile-sheet-backdrop ${mobileSheetOpen ? 'open' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            setMobileSheetOpen(false);
          }}
          aria-hidden="true"
        ></div>

        <div
          className={`hud-group ${mobileSheetOpen ? 'mobile-sheet-open' : ''}`}
          id="hud-right"
        >
          <div
            className="mobile-sheet-handle-wrap"
            onClick={(e) => {
              e.stopPropagation();
              setMobileSheetOpen(false);
            }}
            aria-hidden="true"
          >
            <div className="mobile-sheet-handle"></div>
          </div>

          <div className="mobile-sheet-header">
            <span className="mobile-sheet-title">Controls</span>
            <button
              type="button"
              className="mobile-sheet-close"
              id="btn-mobile-sheet-close"
              onClick={(e) => {
                e.stopPropagation();
                setMobileSheetOpen(false);
              }}
              aria-label="Close Controls"
            >
              Close ✕
            </button>
          </div>

          <div className="mobile-sheet-section-label">Game Actions</div>

          <button
            type="button"
            className="hud-btn primary"
            id="btn-lobby"
            title="Play Online Multiplayer or Switch Mode"
            onClick={() => setMobileSheetOpen(false)}
          >
            Online
          </button>
          <button
            type="button"
            className="hud-btn"
            id="btn-side-toggle"
            title="Switch between Playing as White and Playing as Black"
            onClick={() => setMobileSheetOpen(false)}
          >
            Play as Black
          </button>
          <button
            type="button"
            className="hud-btn"
            id="btn-undo"
            disabled
            title="Undo last move (Shortcut: Z or Ctrl+Z)"
            onClick={() => setMobileSheetOpen(false)}
          >
            Undo
          </button>
          <button
            type="button"
            className="hud-btn"
            id="btn-bot-level"
            title="Change AI Bot Difficulty Level (Lv.1 - Lv.4)"
            onClick={() => setMobileSheetOpen(false)}
          >
            Bot: Lv.2
          </button>
          <button
            type="button"
            className="hud-btn"
            id="btn-ai-move"
            title="Let the AI make the next move immediately"
            onClick={() => setMobileSheetOpen(false)}
          >
            AI Move
          </button>
          <button
            type="button"
            className="hud-btn"
            id="btn-puzzles"
            title="Solve 100 Chess Puzzles (Easy, Medium, Hard)"
            onClick={() => setMobileSheetOpen(false)}
          >
            Puzzles
          </button>
          <button
            type="button"
            className="hud-btn danger"
            id="btn-resign"
            style={{ display: 'none' }}
            title="Resign current online match"
            onClick={() => setMobileSheetOpen(false)}
          >
            Resign
          </button>
          <button
            type="button"
            className="hud-btn"
            id="btn-reset"
            title="Start a fresh game on the altar"
            onClick={() => setMobileSheetOpen(false)}
          >
            New Game
          </button>

          <div className="hud-divider" aria-hidden="true"></div>
          <div className="mobile-sheet-section-label">
            <span>Camera Views</span>
            <span className="mobile-sheet-section-sub">Tap active view to flip</span>
          </div>

          <button
            type="button"
            className="hud-btn active"
            id="btn-cam-player"
            title="Player Camera (Click again to flip White / Black view)"
          >
            Player Cam
          </button>
          <button
            type="button"
            className="hud-btn"
            id="btn-cam-top"
            title="Overhead Board View (Click again to flip White / Black orientation)"
          >
            Overhead
          </button>
          <button
            type="button"
            className="hud-btn"
            id="btn-cam-side"
            title="Side Profile View (Click again to switch East / West side)"
          >
            Side
          </button>
          <button
            type="button"
            className="hud-btn"
            id="btn-cam-wide"
            title="Wide Cathedral View (Click again to switch North Rose / South Narthex)"
          >
            Cathedral
          </button>

          <div className="hud-divider" aria-hidden="true"></div>
          <div className="mobile-sheet-section-label">Display &amp; Gestures</div>

          <button
            type="button"
            className="hud-btn"
            id="btn-sound"
            title="Toggle Sound Effects (Shortcut: M)"
            onClick={() => setMobileSheetOpen(false)}
          >
            Sound On
          </button>
          <button
            type="button"
            className="hud-btn"
            id="btn-quality"
            title="Graphics Quality: Auto / Smooth (Low-End PC) / High"
            onClick={() => setMobileSheetOpen(false)}
          >
            GFX: Auto
          </button>
          <button
            type="button"
            className="hud-btn"
            id="btn-hide-ui"
            title="Toggle HUD visibility (Shortcut: H)"
            onClick={() => setMobileSheetOpen(false)}
          >
            Hide UI [H]
          </button>

          <div className="mobile-sheet-hint">
            <strong>Touch:</strong> Tap Piece to Move &nbsp;•&nbsp; 1-Finger Drag: Orbit &nbsp;•&nbsp; 2-Finger Drag: Pan &nbsp;•&nbsp; Pinch: Zoom
          </div>
        </div>
      </div>

      <div id="puzzle-bar" className="puzzle-bar" style={{ display: 'none' }}>
        <div className="puzzle-bar-info">
          <span className="puzzle-badge" id="puzzle-badge">Puzzle #1 • Easy</span>
          <span className="puzzle-title" id="puzzle-title">Scholar&apos;s Strike</span>
          <span className="puzzle-msg" id="puzzle-msg">White to move — find the winning tactic!</span>
        </div>
        <div className="puzzle-bar-actions">
          <button type="button" className="hud-btn compact" id="btn-puzzle-hint" title="Show tactical hint">
            Hint
          </button>
          <button type="button" className="hud-btn compact" id="btn-puzzle-retry" title="Reset this puzzle">
            Retry
          </button>
          <button type="button" className="hud-btn compact" id="btn-puzzle-prev" title="Previous Puzzle">
            ‹ Prev
          </button>
          <button type="button" className="hud-btn compact" id="btn-puzzle-next" title="Next Puzzle">
            Next ›
          </button>
          <button type="button" className="hud-btn compact danger" id="btn-puzzle-exit" title="Exit Puzzle Mode">
            Exit
          </button>
        </div>
      </div>

      <div id="hud-bottom">
        <div className="hint-pill" id="controls-hint">
          <strong>Controls:</strong> Click Piece to Move &nbsp;•&nbsp; Z: Undo &nbsp;•&nbsp; Left-Drag: Orbit &nbsp;•&nbsp; Right-Drag: Pan &nbsp;•&nbsp; Scroll: Zoom &nbsp;•&nbsp; M: Sound &nbsp;•&nbsp; H: Hide UI
        </div>
        <div className="captured-pill" id="captured-tray"></div>
      </div>

      {/* Online Multiplayer & Mode Selection Lobby Modal */}
      <div id="lobby-modal" className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="lobby-title">
        <div className="modal-card">
          <div className="modal-header">
            <h2 className="modal-title" id="lobby-title">Sanctum Matchmaking</h2>
            <button type="button" className="modal-close" id="btn-close-lobby" aria-label="Close Lobby">
              ✕
            </button>
          </div>

          <div className="modal-tabs">
            <button type="button" className="modal-tab active" id="tab-multi">
              Online Match
            </button>
            <button type="button" className="modal-tab" id="tab-single">
              Solo vs AI
            </button>
            <button type="button" className="modal-tab" id="tab-puzzles">
              Puzzles (100)
            </button>
          </div>

          <div id="panel-multi" className="modal-panel">
            <p className="modal-desc">
              Create a private duel room and share the code or link with your opponent, or join an active room.
            </p>

            <div className="modal-field-label">Choose Your Side</div>
            <div className="side-picker">
              <button type="button" className="side-pick-btn selected" id="pick-mp-white">
                ♔ White
              </button>
              <button type="button" className="side-pick-btn" id="pick-mp-black">
                ♚ Black
              </button>
              <button type="button" className="side-pick-btn" id="pick-mp-random">
                ✦ Random
              </button>
            </div>

            <button type="button" className="modal-primary-btn" id="btn-create-room">
              Create Online Room
            </button>

            <div id="room-created-panel" className="room-created-box" style={{ display: 'none' }}>
              <div className="room-code-label">Active Room Code</div>
              <div className="room-code-value" id="modal-room-code">----</div>
              <div className="room-presence-row" id="modal-room-presence">
                <span className="presence-badge" id="presence-white">♔ White: Waiting</span>
                <span className="presence-badge" id="presence-black">♚ Black: Waiting</span>
              </div>
              <div className="room-seat-label" id="modal-seat-label">Your Seat: White</div>
              <div className="room-share-actions">
                <button type="button" className="modal-sec-btn" id="btn-copy-code">
                  Copy Code
                </button>
                <button type="button" className="modal-sec-btn" id="btn-copy-link">
                  Copy Invite Link
                </button>
                <button type="button" className="modal-sec-btn" id="btn-swap-rematch" style={{ display: 'none' }}>
                  Rematch (Swap Sides)
                </button>
                <button type="button" className="modal-primary-btn compact" id="btn-enter-created-room">
                  Return to Board
                </button>
              </div>
            </div>

            <div className="modal-or-divider">
              <span>Or Join Existing Room</span>
            </div>

            <div className="join-row">
              <input
                type="text"
                id="input-room-code"
                className="modal-input"
                maxLength={8}
                placeholder="ROOM CODE (E.G. K7M2)"
                autoComplete="off"
              />
              <button type="button" className="modal-primary-btn join-btn" id="btn-join-room">
                Join Room
              </button>
            </div>

            <div className="modal-status-msg" id="mp-status-msg">
              Ready to host or join a live online match.
            </div>

            <button
              type="button"
              className="modal-sec-btn full-width"
              id="btn-leave-room"
              style={{ display: 'none', marginTop: '10px' }}
            >
              Leave Online Room (Return to Solo)
            </button>
          </div>

          <div id="panel-single" className="modal-panel" style={{ display: 'none' }}>
            <p className="modal-desc">
              Challenge the Sanctum Tactical AI offline on your chosen side and difficulty level.
            </p>
            <div className="modal-field-label">Select Side</div>
            <div className="side-picker">
              <button type="button" className="side-pick-btn selected" id="pick-sp-white">
                ♔ Play as White
              </button>
              <button type="button" className="side-pick-btn" id="pick-sp-black">
                ♚ Play as Black
              </button>
            </div>
            <div className="modal-field-label">Bot Difficulty Level</div>
            <div className="ai-level-picker">
              <button type="button" className="ai-level-btn" id="pick-ai-lvl-1" data-lvl="1">
                <span className="ai-lvl-num">Lv.1</span>
                <span className="ai-lvl-name">Novice</span>
              </button>
              <button type="button" className="ai-level-btn selected" id="pick-ai-lvl-2" data-lvl="2">
                <span className="ai-lvl-num">Lv.2</span>
                <span className="ai-lvl-name">Club</span>
              </button>
              <button type="button" className="ai-level-btn" id="pick-ai-lvl-3" data-lvl="3">
                <span className="ai-lvl-num">Lv.3</span>
                <span className="ai-lvl-name">Tactical</span>
              </button>
              <button type="button" className="ai-level-btn" id="pick-ai-lvl-4" data-lvl="4">
                <span className="ai-lvl-num">Lv.4</span>
                <span className="ai-lvl-name">Master</span>
              </button>
            </div>
            <button type="button" className="modal-primary-btn" id="btn-start-single">
              Start Solo Match
            </button>
          </div>

          <div id="panel-puzzles" className="modal-panel" style={{ display: 'none' }}>
            <div className="puzzle-summary-row">
              <span className="puzzle-progress-summary" id="puzzle-progress-summary">Solved: 0 / 100</span>
              <span className="puzzle-subhint">Select any puzzle to play on the 3D board</span>
            </div>
            <div className="puzzle-filter-row">
              <button type="button" className="puzzle-filter-btn active" id="filter-puzzle-all" data-diff="all">
                All (100)
              </button>
              <button type="button" className="puzzle-filter-btn" id="filter-puzzle-easy" data-diff="easy">
                Easy (35)
              </button>
              <button type="button" className="puzzle-filter-btn" id="filter-puzzle-medium" data-diff="medium">
                Medium (35)
              </button>
              <button type="button" className="puzzle-filter-btn" id="filter-puzzle-hard" data-diff="hard">
                Hard (30)
              </button>
            </div>
            <div className="puzzle-list" id="puzzle-list"></div>
          </div>
        </div>
      </div>

      {/* Pawn Promotion Choice Overlay */}
      <div id="promotion-modal" className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="promo-title">
        <div className="modal-card promo-card">
          <div className="checkmate-ornament">✦ &nbsp; Royal Ascension &nbsp; ✦</div>
          <h2 className="modal-title promo-title" id="promo-title">Promote Vanguard</h2>
          <p className="modal-desc">Select the Royal Champion to summon onto the promotion square:</p>
          <div className="promo-grid">
            <button type="button" className="promo-btn" id="btn-promo-queen" data-promo="queen">
              <span className="promo-glyph">♕</span>
              <span className="promo-name">Queen</span>
            </button>
            <button type="button" className="promo-btn" id="btn-promo-rook" data-promo="rook">
              <span className="promo-glyph">♖</span>
              <span className="promo-name">Rook</span>
            </button>
            <button type="button" className="promo-btn" id="btn-promo-bishop" data-promo="bishop">
              <span className="promo-glyph">♗</span>
              <span className="promo-name">Bishop</span>
            </button>
            <button type="button" className="promo-btn" id="btn-promo-knight" data-promo="knight">
              <span className="promo-glyph">♘</span>
              <span className="promo-name">Knight</span>
            </button>
          </div>
          <button type="button" className="modal-sec-btn full-width" id="btn-promo-cancel" style={{ marginTop: '12px' }}>
            Cancel Move
          </button>
        </div>
      </div>

      <div id="checkmate-overlay" role="status" aria-live="polite">
        <div className="checkmate-banner">
          <div className="checkmate-ornament">✦ &nbsp; Sanctum Judgment &nbsp; ✦</div>
          <div className="checkmate-crown" id="checkmate-crown">♔</div>
          <div className="checkmate-title" id="checkmate-title">Checkmate</div>
          <div className="checkmate-rule"></div>
          <div className="checkmate-subtitle" id="checkmate-subtitle">
            White Triumphs • The Black King Has Fallen
          </div>
          <div className="checkmate-actions">
            <button type="button" className="checkmate-btn" id="btn-checkmate-replay">
              Replay King Fall
            </button>
            <button type="button" className="checkmate-btn" id="btn-checkmate-newgame">
              New Game
            </button>
            <button type="button" className="checkmate-btn secondary" id="btn-checkmate-dismiss">
              Dismiss
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

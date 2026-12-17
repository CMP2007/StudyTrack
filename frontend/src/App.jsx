import { useEffect, useRef, useState } from 'react';
import ConfirmDialog from './components/ConfirmDialog.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import StatusNotice from './components/StatusNotice.jsx';
import Tabs from './components/Tabs.jsx';
import LiveSessionStartForm from './live/LiveSessionStartForm.jsx';
import LiveTimerCard from './live/LiveTimerCard.jsx';
import { useLiveTimer } from './live/useLiveTimer.js';
import { TABS } from './navigation/tabs.js';
import { useTabRoute } from './navigation/useTabRoute.js';
import SeedPrompt from './seed/SeedPrompt.jsx';
import HistoryView from './sessions/HistoryView.jsx';
import SessionForm from './sessions/SessionForm.jsx';
import { buildDeleteMessage } from './sessions/deleteMessage.js';
import { useSessionMutations } from './sessions/useSessionMutations.js';
import StatsDashboard from './stats/StatsDashboard.jsx';
import StatsPanel from './stats/StatsPanel.jsx';
import ThemesDialog from './themes/ThemesDialog.jsx';

const DISCARD_MESSAGE =
  'Se perderá el tiempo registrado y no se guardará ninguna clase. Esta acción no se puede deshacer.';

function App() {
  const { tab, selectTab } = useTabRoute();
  const {
    createSession,
    updateSession,
    removeSession,
    saving,
    deleting,
    error: mutationError,
    clearError,
  } = useSessionMutations();
  const {
    timer,
    getElapsedSeconds,
    dialog,
    draft,
    restoreNotice,
    maxNotice,
    minimumNotice,
    storageWarning,
    start,
    pause,
    resume,
    requestFinalize,
    requestDiscard,
    cancelDialog,
    confirmDiscard,
    completeFinalize,
  } = useLiveTimer();
  const [formState, setFormState] = useState({ open: false, session: null });
  const [toDelete, setToDelete] = useState(null);
  const [themesOpen, setThemesOpen] = useState(false);
  const [startOpen, setStartOpen] = useState(false);
  const startButtonRef = useRef(null);
  const liveAnchorRef = useRef(null);
  const wasActiveRef = useRef(Boolean(timer));

  // Cambiar de pestaña (incluido Atrás/Adelante) cierra los diálogos abiertos,
  // también los del cronómetro, que vuelve a su estado anterior.
  useEffect(() => {
    setFormState({ open: false, session: null });
    setToDelete(null);
    setThemesOpen(false);
    setStartOpen(false);
    cancelDialog();
    clearError();
  }, [tab, cancelDialog, clearError]);

  // El botón que abrió el modal desaparece con la tarjeta; al terminar el
  // cronómetro el foco vuelve al botón de inicio que reaparece.
  useEffect(() => {
    if (wasActiveRef.current && !timer) {
      startButtonRef.current?.focus();
    }
    wasActiveRef.current = Boolean(timer);
  }, [timer]);

  function openCreate() {
    clearError();
    setFormState({ open: true, session: null });
  }

  function openEdit(session) {
    clearError();
    setFormState({ open: true, session });
  }

  function closeForm() {
    setFormState({ open: false, session: null });
    clearError();
  }

  async function handleSubmit(payload) {
    if (formState.session) {
      await updateSession(formState.session.id, payload);
    } else {
      await createSession(payload);
    }
    closeForm();
  }

  function requestDelete(session) {
    clearError();
    setToDelete(session);
  }

  function closeDeleteDialog() {
    setToDelete(null);
    clearError();
  }

  async function handleConfirmDelete() {
    if (!toDelete) return;
    if (await removeSession(toDelete.id)) closeDeleteDialog();
  }

  function handleStartLive(payload) {
    start(payload);
    setStartOpen(false);
  }

  async function handleFinalSubmit(payload) {
    await createSession(payload);
    completeFinalize();
  }

  function closeFinalDialog() {
    clearError();
    cancelDialog();
  }

  const liveDialogOpen = dialog !== null || startOpen;

  return (
    <div className={`app${timer ? ' app--live-timer' : ''}`}>
      <header className="app__header">
        <div className="app__brand">
          <h1 className="app__title">StudyTrack</h1>
          <p className="app__subtitle">Control de tus horas de estudio</p>
          <Tabs tabs={TABS} active={tab} onChange={selectTab} />
        </div>
        <div className="app__actions">
          <button type="button" className="button button--ghost" onClick={() => setThemesOpen(true)}>
            Temáticas
          </button>
          <div className="app__actions-main">
            <button type="button" className="button button--primary" onClick={openCreate}>
              + Nueva clase
            </button>
            {!timer ? (
              <button
                ref={startButtonRef}
                type="button"
                className="button button--ghost live-start"
                onClick={() => setStartOpen(true)}
              >
                Registrar clase en vivo
              </button>
            ) : (
              // Copia invisible del botón: reserva su ancho y altura para que
              // la tarjeta se coloque encima sin que la cabecera cambie de
              // tamaño (RF-31). No es enfocable ni se anuncia.
              <button
                ref={liveAnchorRef}
                type="button"
                className="button button--ghost live-start live-start-anchor"
                aria-hidden="true"
                tabIndex={-1}
                disabled
              >
                Registrar clase en vivo
              </button>
            )}
          </div>
        </div>
      </header>

      {timer && (
        <LiveTimerCard
          timer={timer}
          getElapsedSeconds={getElapsedSeconds}
          restoreNotice={restoreNotice}
          maxNotice={maxNotice}
          minimumNotice={minimumNotice}
          storageWarning={storageWarning}
          keepExpanded={dialog !== null}
          anchorRef={liveAnchorRef}
          onPause={pause}
          onResume={resume}
          onRequestDiscard={requestDiscard}
          onRequestFinalize={requestFinalize}
        />
      )}

      <main className="app__content" tabIndex={-1}>
        {/* Si una escritura falla tras cerrarse su diálogo por navegación, el
            error se anuncia aquí; con un diálogo abierto no se duplica. */}
        {mutationError && !formState.open && !toDelete && !themesOpen && !liveDialogOpen && (
          <StatusNotice>{mutationError}</StatusNotice>
        )}
        {/* key={tab} reinicia el límite de error al cambiar de pestaña */}
        <ErrorBoundary key={tab}>
          {tab === 'home' && <StatsDashboard />}
          {tab === 'history' && <HistoryView onEdit={openEdit} onDelete={requestDelete} />}
          {tab === 'stats' && <StatsPanel onEdit={openEdit} onDelete={requestDelete} />}
        </ErrorBoundary>
      </main>

      <LiveSessionStartForm
        open={startOpen}
        onClose={() => setStartOpen(false)}
        onStart={handleStartLive}
      />

      <SessionForm
        open={formState.open}
        session={formState.session}
        onClose={closeForm}
        onSubmit={handleSubmit}
        saving={saving}
      />

      <SessionForm
        open={dialog === 'final'}
        session={null}
        initialValues={draft}
        durationLocked
        title="Finalizar clase"
        onClose={closeFinalDialog}
        onSubmit={handleFinalSubmit}
        saving={saving}
      />

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Eliminar clase"
        message={buildDeleteMessage(toDelete)}
        onConfirm={handleConfirmDelete}
        onCancel={closeDeleteDialog}
        error={mutationError}
        busy={deleting}
      />

      <ConfirmDialog
        open={dialog === 'discard'}
        title="Descartar la clase en vivo"
        message={DISCARD_MESSAGE}
        confirmLabel="Descartar"
        cancelLabel="Seguir con la clase"
        onConfirm={confirmDiscard}
        onCancel={cancelDialog}
      />

      <SeedPrompt />

      {themesOpen && <ThemesDialog onClose={() => setThemesOpen(false)} />}
    </div>
  );
}

export default App;

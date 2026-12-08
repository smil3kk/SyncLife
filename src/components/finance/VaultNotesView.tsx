import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckSquare,
  Copy,
  Download,
  ExternalLink,
  FileImage,
  FileText,
  FolderLock,
  Loader2,
  Pencil,
  Pin,
  Plus,
  Search,
  Square,
  StickyNote,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  SharedNote,
  SharedNoteCategory,
  SharedNoteChecklistItem,
  VaultDocument,
  VaultDocumentCategory,
} from '../../types/synclife';
import type {
  AddVaultDocumentPayload,
  SaveSharedNotePayload,
  UploadedVaultFileResult,
} from '../../services/syncLifeFirestore';
import {
  buildNoteCopyText,
  filterAndSortSharedNotes,
  formatFileSizeLabel,
  getDocumentExpiryAlert,
  SHARED_NOTE_CATEGORIES,
  SHARED_NOTE_CATEGORY_TABS,
  VAULT_CATEGORIES,
  VAULT_CATEGORY_TABS,
  type SharedNoteCategoryTab,
  type VaultCategoryTab,
} from '../../utils/vaultHelpers';
import { formatPolishDateKey } from '../../utils/petCareHelpers';

type VaultNotesSubView = 'vault' | 'notes';

interface VaultNotesViewProps {
  documents: VaultDocument[];
  notes: SharedNote[];
  onUploadVaultFile: (file: File) => Promise<UploadedVaultFileResult>;
  onAddDocument: (payload: AddVaultDocumentPayload) => void | Promise<void>;
  onDeleteDocument: (docId: string) => void | Promise<void>;
  onAddNote: (payload: SaveSharedNotePayload) => void | Promise<void>;
  onUpdateNote: (
    noteId: string,
    patch: Partial<SaveSharedNotePayload>
  ) => void | Promise<void>;
  onDeleteNote: (noteId: string) => void | Promise<void>;
}

function createChecklistItemId(): string {
  return `chk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function getNoteCategoryTone(category: SharedNoteCategory): string {
  switch (category) {
    case 'Ważne kody i dane':
      return 'border-[var(--accent)]/35 bg-[var(--accent-soft)] text-[var(--accent)]';
    case 'Filmy i seriale':
      return 'border-purple-500/35 bg-purple-500/12 text-purple-300';
    case 'Pomysły na wyjścia':
      return 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300';
    default:
      return 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]';
  }
}

export function VaultNotesView({
  documents,
  notes,
  onUploadVaultFile,
  onAddDocument,
  onDeleteDocument,
  onAddNote,
  onUpdateNote,
  onDeleteNote,
}: VaultNotesViewProps) {
  const [activeView, setActiveView] = useState<VaultNotesSubView>('vault');

  // --- Sub-view A (Vault) state ---
  const [vaultCategory, setVaultCategory] = useState<VaultCategoryTab>('Wszystkie');
  const [addDocOpen, setAddDocOpen] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docCategory, setDocCategory] = useState<VaultDocumentCategory>(
    'Mieszkanie (Umowa / Protokół)'
  );
  const [docIssuer, setDocIssuer] = useState('');
  const [docExpiry, setDocExpiry] = useState('');
  const [docNotes, setDocNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [docSubmitting, setDocSubmitting] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [previewImageDoc, setPreviewImageDoc] = useState<VaultDocument | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // --- Sub-view B (Shared Notes) state ---
  const [noteQuery, setNoteQuery] = useState('');
  const [noteCategory, setNoteCategory] = useState<SharedNoteCategoryTab>('Wszystkie');
  const [copiedNoteId, setCopiedNoteId] = useState<string | null>(null);
  const [inlineCheckDrafts, setInlineCheckDrafts] = useState<Record<string, string>>({});

  // Add / Edit Note modal state
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteFormCategory, setNoteFormCategory] =
    useState<SharedNoteCategory>('Ważne kody i dane');
  const [noteContent, setNoteContent] = useState('');
  const [noteChecklist, setNoteChecklist] = useState<SharedNoteChecklistItem[]>([]);
  const [newCheckItemText, setNewCheckItemText] = useState('');
  const [notePinned, setNotePinned] = useState(false);
  const [noteSubmitting, setNoteSubmitting] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);

  // --- Derived Vault data ---
  const expiringDocs = useMemo(() => {
    return documents
      .map((doc) => ({ doc, alert: getDocumentExpiryAlert(doc.expiresAt) }))
      .filter((entry) => entry.alert !== null)
      .sort((a, b) => (a.alert?.daysUntil ?? 999) - (b.alert?.daysUntil ?? 999));
  }, [documents]);

  const filteredDocuments = useMemo(() => {
    if (vaultCategory === 'Wszystkie') return documents;
    return documents.filter((d) => d.category === vaultCategory);
  }, [documents, vaultCategory]);

  // --- Derived Notes data ---
  const visibleNotes = useMemo(
    () => filterAndSortSharedNotes(notes, noteQuery, noteCategory),
    [notes, noteQuery, noteCategory]
  );

  // --- Handlers: Vault ---
  const resetDocForm = () => {
    setDocTitle('');
    setDocCategory('Mieszkanie (Umowa / Protokół)');
    setDocIssuer('');
    setDocExpiry('');
    setDocNotes('');
    setSelectedFile(null);
    setDocError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleOpenAddDoc = () => {
    resetDocForm();
    if (vaultCategory !== 'Wszystkie') {
      setDocCategory(vaultCategory);
    }
    setAddDocOpen(true);
  };

  const handleSubmitDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = docTitle.trim();
    if (!cleanTitle) {
      setDocError('Wpisz nazwę dokumentu (np. „Umowa najmu” lub „Gwarancja pralki”).');
      return;
    }

    setDocSubmitting(true);
    setDocError(null);

    try {
      let uploaded: UploadedVaultFileResult | null = null;
      if (selectedFile) {
        uploaded = await onUploadVaultFile(selectedFile);
      }

      await onAddDocument({
        title: cleanTitle,
        category: docCategory,
        issuer: docIssuer.trim(),
        expiresAt: docExpiry.trim() || null,
        notes: docNotes.trim(),
        storagePath: uploaded?.storagePath ?? null,
        fileUrl: uploaded?.fileUrl ?? null,
        fileName: uploaded?.fileName ?? null,
        fileSizeLabel: uploaded?.fileSizeLabel ?? 'Wpis tekstowy',
        mimeType: uploaded?.mimeType ?? null,
      });

      setAddDocOpen(false);
      resetDocForm();
    } catch (err) {
      setDocError(
        err instanceof Error
          ? err.message
          : 'Nie udało się zapisać dokumentu. Spróbuj ponownie.'
      );
    } finally {
      setDocSubmitting(false);
    }
  };

  // --- Handlers: Shared Notes ---
  const openCreateNoteModal = () => {
    setEditingNoteId(null);
    setNoteTitle('');
    setNoteFormCategory(
      noteCategory !== 'Wszystkie' ? noteCategory : 'Ważne kody i dane'
    );
    setNoteContent('');
    setNoteChecklist([]);
    setNewCheckItemText('');
    setNotePinned(false);
    setNoteError(null);
    setNoteModalOpen(true);
  };

  const openEditNoteModal = (note: SharedNote) => {
    setEditingNoteId(note.id);
    setNoteTitle(note.title);
    setNoteFormCategory(note.category);
    setNoteContent(note.content);
    setNoteChecklist(note.checklist.map((item) => ({ ...item })));
    setNewCheckItemText('');
    setNotePinned(note.isPinned);
    setNoteError(null);
    setNoteModalOpen(true);
  };

  const handleAddFormChecklistItem = () => {
    const clean = newCheckItemText.trim();
    if (!clean) return;
    setNoteChecklist((prev) => [
      ...prev,
      { id: createChecklistItemId(), text: clean.slice(0, 200), done: false },
    ]);
    setNewCheckItemText('');
  };

  const handleSubmitNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = noteTitle.trim();
    if (!cleanTitle) {
      setNoteError('Dodaj tytuł notatki (np. „Hasło do Wi-Fi” lub „Filmy na weekend”).');
      return;
    }

    // If the user typed a checklist item without clicking "+", include it automatically
    const finalChecklist = newCheckItemText.trim()
      ? [
          ...noteChecklist,
          {
            id: createChecklistItemId(),
            text: newCheckItemText.trim().slice(0, 200),
            done: false,
          },
        ]
      : noteChecklist;

    setNoteSubmitting(true);
    setNoteError(null);

    try {
      const payload: SaveSharedNotePayload = {
        title: cleanTitle,
        category: noteFormCategory,
        content: noteContent.trim(),
        checklist: finalChecklist,
        isPinned: notePinned,
      };

      if (editingNoteId) {
        await onUpdateNote(editingNoteId, payload);
      } else {
        await onAddNote(payload);
      }

      setNoteModalOpen(false);
      setNewCheckItemText('');
    } catch (err) {
      setNoteError(
        err instanceof Error ? err.message : 'Nie udało się zapisać notatki.'
      );
    } finally {
      setNoteSubmitting(false);
    }
  };

  const handleCopyNote = async (note: SharedNote) => {
    const text = buildNoteCopyText(note);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const area = document.createElement('textarea');
        area.value = text;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        document.body.removeChild(area);
      }
      setCopiedNoteId(note.id);
      window.setTimeout(() => {
        setCopiedNoteId((curr) => (curr === note.id ? null : curr));
      }, 1800);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  const handleToggleChecklistItem = async (
    note: SharedNote,
    itemId: string
  ) => {
    const nextChecklist = note.checklist.map((item) =>
      item.id === itemId ? { ...item, done: !item.done } : item
    );
    await onUpdateNote(note.id, { checklist: nextChecklist });
  };

  const handleInlineAddChecklistItem = async (note: SharedNote) => {
    const raw = (inlineCheckDrafts[note.id] ?? '').trim();
    if (!raw) return;
    const nextChecklist = [
      ...note.checklist,
      { id: createChecklistItemId(), text: raw.slice(0, 200), done: false },
    ];
    setInlineCheckDrafts((prev) => ({ ...prev, [note.id]: '' }));
    await onUpdateNote(note.id, { checklist: nextChecklist });
  };

  const handleTogglePin = async (note: SharedNote) => {
    await onUpdateNote(note.id, { isPinned: !note.isPinned });
  };

  return (
    <div className="space-y-5">
      {/* 2-way sub-view switcher: Teczka Dokumentów vs Wspólne Notatki */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setActiveView('vault')}
          className={`flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border px-3 py-2.5 text-xs font-semibold transition-all sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
            activeView === 'vault'
              ? 'border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <FolderLock className="h-4 w-4 shrink-0" />
          <span className="truncate">Teczka Dokumentów</span>
          <span className="rounded-full bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
            {documents.length}
          </span>
          {expiringDocs.length > 0 && (
            <span
              title={`${expiringDocs.length} dokument(y) wymaga uwagi`}
              className="h-2 w-2 shrink-0 rounded-full bg-amber-400"
            />
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveView('notes')}
          className={`flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border px-3 py-2.5 text-xs font-semibold transition-all sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
            activeView === 'notes'
              ? 'border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          <StickyNote className="h-4 w-4 shrink-0" />
          <span className="truncate">Wspólne Notatki i Kody</span>
          <span className="rounded-full bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
            {notes.length}
          </span>
        </button>
      </div>

      {/* ================================================================= */}
      {/* SUB-VIEW A: TECZKA DOKUMENTÓW (VAULT)                             */}
      {/* ================================================================= */}
      {activeView === 'vault' && (
        <div className="space-y-4">
          {/* Expiring soon alert banner */}
          {expiringDocs.length > 0 && (
            <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-amber-200">
                    Zbliżające się terminy w Teczce ({expiringDocs.length})
                  </p>
                  <ul className="mt-1.5 space-y-1 text-xs text-amber-100/90">
                    {expiringDocs.map(({ doc, alert }) => (
                      <li
                        key={doc.id}
                        className="flex flex-wrap items-center justify-between gap-2"
                      >
                        <span className="font-medium">{doc.title}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-semibold ${
                            alert?.tone === 'expired' || alert?.tone === 'urgent'
                              ? 'bg-red-500/20 text-red-200'
                              : 'bg-amber-500/20 text-amber-200'
                          }`}
                        >
                          {alert?.label}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* Header & Add button */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--text-primary)]">
                Teczka Dokumentów (Vault)
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Umowy, protokoły, gwarancje AGD i książeczka kota zawsze pod ręką.
              </p>
            </div>
            <button
              type="button"
              onClick={handleOpenAddDoc}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              Dodaj dokument
            </button>
          </div>

          {/* Category filter pills */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {VAULT_CATEGORY_TABS.map((cat) => {
              const active = vaultCategory === cat;
              const count =
                cat === 'Wszystkie'
                  ? documents.length
                  : documents.filter((d) => d.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setVaultCategory(cat)}
                  className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                    active
                      ? 'border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {cat}{' '}
                  <span className="ml-1 font-mono text-[11px] opacity-80">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Documents Grid */}
          {filteredDocuments.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-card)] p-8 text-center">
              <FolderLock className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
              <p className="mt-3 text-sm font-medium text-[var(--text-primary)]">
                Brak dokumentów w tej kategorii
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Wrzuć skan umowy najmu, paragon za pralkę lub zdjęcie książeczki zdrowia kota.
              </p>
              <button
                type="button"
                onClick={handleOpenAddDoc}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]/50"
              >
                <Plus className="h-3.5 w-3.5" />
                Dodaj pierwszy dokument
              </button>
            </div>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2">
              {filteredDocuments.map((doc) => {
                const expiryAlert = getDocumentExpiryAlert(doc.expiresAt);
                const isImage = Boolean(
                  doc.mimeType?.startsWith('image/') && doc.fileUrl
                );

                return (
                  <article
                    key={doc.id}
                    className={`flex flex-col justify-between rounded-2xl border bg-[var(--bg-card)] p-4 transition-colors ${
                      expiryAlert
                        ? expiryAlert.tone === 'expired' ||
                          expiryAlert.tone === 'urgent'
                          ? 'border-red-500/45'
                          : 'border-amber-500/45'
                        : 'border-[var(--border-subtle)]'
                    }`}
                  >
                    <div>
                      {/* Top row: icon + title + delete */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-start gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                            {isImage ? (
                              <FileImage className="h-5 w-5" />
                            ) : (
                              <FileText className="h-5 w-5" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-sm font-semibold text-[var(--text-primary)] leading-snug">
                              {doc.title}
                            </h3>
                            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                              {doc.category}
                              {doc.issuer ? ` · ${doc.issuer}` : ''}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => void onDeleteDocument(doc.id)}
                          aria-label={`Usuń dokument ${doc.title}`}
                          className="rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-red-500/12 hover:text-red-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      {/* Expiry alert & metadata pills */}
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        {expiryAlert && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              expiryAlert.tone === 'expired' ||
                              expiryAlert.tone === 'urgent'
                                ? 'border border-red-500/40 bg-red-500/15 text-red-300'
                                : 'border border-amber-500/40 bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            <AlertTriangle className="h-3 w-3" />
                            {expiryAlert.label}
                          </span>
                        )}
                        <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                          {doc.fileSizeLabel}
                        </span>
                        {doc.expiresAt && (
                          <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                            Do {formatPolishDateKey(doc.expiresAt)}
                          </span>
                        )}
                      </div>

                      {/* Image thumbnail preview if available */}
                      {isImage && doc.fileUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewImageDoc(doc)}
                          className="mt-3 block w-full overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
                        >
                          <img
                            src={doc.fileUrl}
                            alt={doc.title}
                            className="h-36 w-full object-cover transition-transform hover:scale-[1.02]"
                            loading="lazy"
                          />
                        </button>
                      )}

                      {/* Notes */}
                      {doc.notes && (
                        <p className="mt-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                          {doc.notes}
                        </p>
                      )}
                    </div>

                    {/* Bottom 1-tap View / Download actions */}
                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
                      {doc.fileUrl ? (
                        <>
                          {isImage ? (
                            <button
                              type="button"
                              onClick={() => setPreviewImageDoc(doc)}
                              className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]/50"
                            >
                              <ExternalLink className="h-3.5 w-3.5 text-[var(--accent)]" />
                              Podgląd
                            </button>
                          ) : (
                            <a
                              href={doc.fileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]/50"
                            >
                              <ExternalLink className="h-3.5 w-3.5 text-[var(--accent)]" />
                              Otwórz plik
                            </a>
                          )}
                          <a
                            href={doc.fileUrl}
                            download={doc.fileName ?? `${doc.title}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Pobierz
                          </a>
                        </>
                      ) : (
                        <span className="text-[11px] text-[var(--text-muted)]">
                          {doc.fileName
                            ? `Przykładowy wpis (${doc.fileName}) — dodaj własny plik przyciskiem powyżej.`
                            : 'Wpis bez załączonego pliku.'}
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-VIEW B: WSPÓLNE NOTATKI I KODY                                */}
      {/* ================================================================= */}
      {activeView === 'notes' && (
        <div className="space-y-4">
          {/* Search bar + Add Note CTA */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                value={noteQuery}
                onChange={(e) => setNoteQuery(e.target.value)}
                placeholder="Szukaj hasła Wi-Fi, domofonu, filmu, wymiaru..."
                className="min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] pl-10 pr-9 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
              />
              {noteQuery && (
                <button
                  type="button"
                  onClick={() => setNoteQuery('')}
                  aria-label="Wyczyść wyszukiwanie"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={openCreateNoteModal}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              Nowa notatka
            </button>
          </div>

          {/* Category filter pills */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {SHARED_NOTE_CATEGORY_TABS.map((cat) => {
              const active = noteCategory === cat;
              const count =
                cat === 'Wszystkie'
                  ? notes.length
                  : notes.filter((n) => n.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setNoteCategory(cat)}
                  className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                    active
                      ? 'border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {cat}{' '}
                  <span className="ml-1 font-mono text-[11px] opacity-80">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Notes 2-column responsive grid (1 col on narrow phones) */}
          {visibleNotes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-card)] p-8 text-center">
              <StickyNote className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
              <p className="mt-3 text-sm font-medium text-[var(--text-primary)]">
                {noteQuery.trim()
                  ? `Brak notatek pasujących do „${noteQuery.trim()}”`
                  : 'Brak notatek w tej kategorii'}
              </p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                Zapisz tutaj hasło do Wi-Fi, kod do domofonu, numer konta właściciela albo listę filmów na wieczór.
              </p>
              <button
                type="button"
                onClick={openCreateNoteModal}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]/50"
              >
                <Plus className="h-3.5 w-3.5" />
                Dodaj notatkę
              </button>
            </div>
          ) : (
            <div className="grid gap-3.5 sm:grid-cols-2">
              {visibleNotes.map((note) => {
                const isCopied = copiedNoteId === note.id;
                const doneCount = note.checklist.filter((c) => c.done).length;
                const draftVal = inlineCheckDrafts[note.id] ?? '';

                return (
                  <article
                    key={note.id}
                    className={`flex flex-col justify-between rounded-2xl border bg-[var(--bg-card)] p-4 transition-colors ${
                      note.isPinned
                        ? 'border-[var(--accent)]/45 ring-1 ring-[var(--accent)]/15'
                        : 'border-[var(--border-subtle)]'
                    }`}
                  >
                    <div>
                      {/* Top badges + actions */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${getNoteCategoryTone(
                              note.category
                            )}`}
                          >
                            {note.category}
                          </span>
                          {note.isPinned && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                              <Pin className="h-3 w-3" />
                              Przypięta
                            </span>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleTogglePin(note)}
                            title={
                              note.isPinned
                                ? 'Odepnij z góry'
                                : 'Przypnij na górze'
                            }
                            aria-label={
                              note.isPinned
                                ? `Odepnij notatkę ${note.title}`
                                : `Przypnij notatkę ${note.title} na górze`
                            }
                            className={`rounded-lg p-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                              note.isPinned
                                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                                : 'text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <Pin className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditNoteModal(note)}
                            title="Edytuj notatkę"
                            aria-label={`Edytuj notatkę ${note.title}`}
                            className="rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => void onDeleteNote(note.id)}
                            title="Usuń notatkę"
                            aria-label={`Usuń notatkę ${note.title}`}
                            className="rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-red-500/12 hover:text-red-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Title */}
                      <h3 className="mt-2.5 text-sm font-semibold text-[var(--text-primary)]">
                        {note.title}
                      </h3>

                      {/* Plain text body */}
                      {note.content && (
                        <p className="mt-2 whitespace-pre-line break-words rounded-xl bg-[var(--bg-surface)] px-3 py-2.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                          {note.content}
                        </p>
                      )}

                      {/* Interactive Checklist */}
                      {note.checklist.length > 0 && (
                        <div className="mt-3 space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                            <span>Lista punktów</span>
                            <span className="font-mono tabular-nums">
                              {doneCount}/{note.checklist.length}
                            </span>
                          </div>
                          <ul className="space-y-1">
                            {note.checklist.map((item) => (
                              <li key={item.id}>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleToggleChecklistItem(note, item.id)
                                  }
                                  className="flex w-full items-start gap-2 rounded-lg px-1.5 py-1 text-left text-xs transition-colors hover:bg-[var(--bg-elevated)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)]"
                                >
                                  {item.done ? (
                                    <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                                  ) : (
                                    <Square className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                                  )}
                                  <span
                                    className={
                                      item.done
                                        ? 'text-[var(--text-muted)] line-through'
                                        : 'text-[var(--text-primary)]'
                                    }
                                  >
                                    {item.text}
                                  </span>
                                </button>
                              </li>
                            ))}
                          </ul>

                          {/* Inline quick-add to checklist */}
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              void handleInlineAddChecklistItem(note);
                            }}
                            className="mt-2 flex items-center gap-1.5"
                          >
                            <input
                              type="text"
                              value={draftVal}
                              onChange={(e) =>
                                setInlineCheckDrafts((prev) => ({
                                  ...prev,
                                  [note.id]: e.target.value,
                                }))
                              }
                              placeholder="+ Dopisz punkt..."
                              className="min-h-[34px] flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                            />
                            {draftVal.trim() && (
                              <button
                                type="submit"
                                className="min-h-[34px] rounded-lg bg-[var(--accent)] px-2.5 text-xs font-semibold text-white"
                              >
                                Dodaj
                              </button>
                            )}
                          </form>
                        </div>
                      )}
                    </div>

                    {/* Card footer: metadata + 1-tap Copy button */}
                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                      <span className="truncate text-[11px] text-[var(--text-muted)]">
                        {note.authorName ? `${note.authorName} · ` : ''}
                        {note.updatedAt}
                      </span>

                      <button
                        type="button"
                        onClick={() => void handleCopyNote(note)}
                        className={`inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring-focus)] ${
                          isCopied
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:border-[var(--accent)]/50 hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {isCopied ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            Skopiowano!
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Kopiuj
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: DODAJ DOKUMENT (VAULT)                                     */}
      {/* ================================================================= */}
      {addDocOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Dodaj dokument do Teczki"
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-card)] p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Dodaj dokument do Teczki
              </h3>
              <button
                type="button"
                onClick={() => setAddDocOpen(false)}
                aria-label="Zamknij okno"
                className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmitDocument(e)} className="mt-4 space-y-4">
              {docError && (
                <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                  {docError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Tytuł dokumentu *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  placeholder="np. Umowa najmu, Paragon odkurzacza, Szczepienie kota"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-[var(--text-secondary)]">
                  Kategoria
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {VAULT_CATEGORIES.map((cat) => {
                    const active = docCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setDocCategory(cat)}
                        className={`rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                          active
                            ? 'border-[var(--accent)]/60 bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    Wystawca / Sklep (opcjonalnie)
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={docIssuer}
                    onChange={(e) => setDocIssuer(e.target.value)}
                    placeholder="np. Media Expert, Właściciel"
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)]">
                    Data końca (gwarancja / umowa)
                  </label>
                  <input
                    type="date"
                    value={docExpiry}
                    onChange={(e) => setDocExpiry(e.target.value)}
                    className="mt-1.5 min-h-[42px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                  />
                </div>
              </div>

              {/* File uploader (Image or PDF -> Firebase Storage vault/) */}
              <div>
                <span className="block text-xs font-medium text-[var(--text-secondary)]">
                  Plik (zdjęcie lub PDF, maks. 15 MB)
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,application/pdf,.pdf"
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    setSelectedFile(file);
                    setDocError(null);
                  }}
                  className="hidden"
                />
                <div className="mt-1.5 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-xs font-medium text-[var(--text-primary)] transition-colors hover:border-[var(--accent)]/60"
                  >
                    <Upload className="h-4 w-4 text-[var(--accent)]" />
                    {selectedFile ? (
                      <span className="truncate">
                        {selectedFile.name} (
                        {formatFileSizeLabel(selectedFile.size, selectedFile.type)})
                      </span>
                    ) : (
                      <span>Wybierz plik PDF lub zrób zdjęcie</span>
                    )}
                  </button>
                  {selectedFile && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFile(null);
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                      aria-label="Usuń wybrany plik"
                      className="min-h-[44px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 text-[var(--text-muted)] hover:text-red-400"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Notatki (np. numer polisy, kaucja, numer seryjny)
                </label>
                <textarea
                  rows={3}
                  maxLength={1000}
                  value={docNotes}
                  onChange={(e) => setDocNotes(e.target.value)}
                  placeholder="Najważniejsze szczegóły, żeby nie szukać po stronach PDF..."
                  className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddDocOpen(false)}
                  className="min-h-[42px] rounded-xl border border-[var(--border-subtle)] px-4 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Anuluj
                </button>
                <button
                  type="submit"
                  disabled={docSubmitting}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                >
                  {docSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {docSubmitting ? 'Wysyłanie...' : 'Zapisz w Teczce'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: DODAJ / EDYTUJ WSPÓLNĄ NOTATKĘ                             */}
      {/* ================================================================= */}
      {noteModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingNoteId ? 'Edytuj notatkę' : 'Nowa wspólna notatka'}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-card)] p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                {editingNoteId ? 'Edytuj wspólną notatkę' : 'Nowa wspólna notatka'}
              </h3>
              <button
                type="button"
                onClick={() => setNoteModalOpen(false)}
                aria-label="Zamknij okno"
                className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmitNote(e)} className="mt-4 space-y-4">
              {noteError && (
                <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                  {noteError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Tytuł *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="np. Hasło do Wi-Fi i domofon, Lista seriali"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              <div>
                <span className="block text-xs font-medium text-[var(--text-secondary)]">
                  Kategoria
                </span>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {SHARED_NOTE_CATEGORIES.map((cat) => {
                    const active = noteFormCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setNoteFormCategory(cat)}
                        className={`rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                          active
                            ? 'border-[var(--accent)]/60 bg-[var(--accent-soft)] text-[var(--accent)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)]">
                  Treść / Kody / Dane (opcjonalnie)
                </label>
                <textarea
                  rows={4}
                  maxLength={5000}
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Wpisz hasło Wi-Fi, numer konta właściciela, wymiary wnęki albo zwykłą notatkę..."
                  className="mt-1.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                />
              </div>

              {/* Interactive Checklist Builder */}
              <div>
                <span className="block text-xs font-medium text-[var(--text-secondary)]">
                  Checklista wewnątrz notatki (opcjonalnie)
                </span>
                {noteChecklist.length > 0 && (
                  <ul className="mt-2 space-y-1.5">
                    {noteChecklist.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setNoteChecklist((prev) =>
                              prev.map((c) =>
                                c.id === item.id ? { ...c, done: !c.done } : c
                              )
                            )
                          }
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          {item.done ? (
                            <CheckSquare className="h-4 w-4 shrink-0 text-emerald-400" />
                          ) : (
                            <Square className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                          )}
                          <span
                            className={`truncate ${
                              item.done
                                ? 'text-[var(--text-muted)] line-through'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {item.text}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setNoteChecklist((prev) =>
                              prev.filter((c) => c.id !== item.id)
                            )
                          }
                          aria-label="Usuń punkt"
                          className="rounded-lg p-1 text-[var(--text-muted)] hover:text-red-400"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="mt-2 flex gap-2">
                  <input
                    type="text"
                    maxLength={200}
                    value={newCheckItemText}
                    onChange={(e) => setNewCheckItemText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddFormChecklistItem();
                      }
                    }}
                    placeholder="Dodaj pozycję (np. film, restaurację)..."
                    className="min-h-[40px] flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddFormChecklistItem}
                    className="min-h-[40px] rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-3 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]/60"
                  >
                    + Punkt
                  </button>
                </div>
              </div>

              {/* Pin toggle */}
              <button
                type="button"
                onClick={() => setNotePinned((prev) => !prev)}
                className={`flex min-h-[44px] w-full items-center justify-between rounded-xl border px-3.5 text-xs font-medium transition-colors ${
                  notePinned
                    ? 'border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <Pin className="h-4 w-4" />
                  Przypnij na górze
                </span>
                <span className="font-semibold">
                  {notePinned ? 'Włączone' : 'Wyłączone'}
                </span>
              </button>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNoteModalOpen(false)}
                  className="min-h-[42px] rounded-xl border border-[var(--border-subtle)] px-4 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Anuluj
                </button>
                <button
                  type="submit"
                  disabled={noteSubmitting}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[var(--accent)] px-4 text-xs font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                >
                  {noteSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editingNoteId ? 'Zapisz zmiany' : 'Dodaj notatkę'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* IMAGE LIGHTBOX MODAL FOR VAULT SCANS                              */}
      {/* ================================================================= */}
      {previewImageDoc && previewImageDoc.fileUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Podgląd dokumentu ${previewImageDoc.title}`}
          onClick={() => setPreviewImageDoc(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl overflow-hidden rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-card)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                  {previewImageDoc.title}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {previewImageDoc.category} · {previewImageDoc.fileSizeLabel}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <a
                  href={previewImageDoc.fileUrl}
                  download={previewImageDoc.fileName ?? previewImageDoc.title}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Pobierz
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewImageDoc(null)}
                  aria-label="Zamknij podgląd"
                  className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="flex max-h-[75vh] items-center justify-center bg-black/40 p-2">
              <img
                src={previewImageDoc.fileUrl}
                alt={previewImageDoc.title}
                className="max-h-[72vh] w-auto rounded-xl object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

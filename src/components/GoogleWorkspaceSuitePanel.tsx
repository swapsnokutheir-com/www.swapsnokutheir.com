import { useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GraduationCap,
  Mail,
  Presentation,
  RefreshCw,
  Send,
  StickyNote,
  Upload,
  Users,
} from 'lucide-react';
import { useFirebase } from '../contexts/FirebaseContext';
import {
  appendSheetValues,
  createCalendarEvent,
  createGoogleContact,
  createGoogleDoc,
  createGoogleForm,
  createGooglePresentation,
  createGoogleTask,
  fetchKeepNotes,
  fetchSpreadsheetMetadata,
  fetchSheetValues,
  listCalendarEvents,
  listClassroomCourses,
  listContacts,
  listCourseAnnouncements,
  listDriveFiles,
  listFormResponses,
  listGmailMessages,
  listTaskLists,
  listTasks,
  openGoogleSpreadsheetPicker,
  postCourseAnnouncement,
  sendGmailMessage,
  toggleGoogleTaskCompleted,
  type CalendarEventItem,
  type ClassroomAnnouncement,
  type ClassroomCourse,
  type DriveFileSummary,
  type GmailMessageSummary,
  type GoogleContactItem,
  type GoogleDocSummary,
  type GoogleFormSummary,
  type GooglePickerPickedDoc,
  type GoogleSlidesSummary,
  type GoogleTaskItem,
  type GoogleTaskList,
  type SpreadsheetMetadata,
} from '../services/googleWorkspace';
import type { Product } from '../types/commerce';
import { GoogleSignInButton } from './GoogleSignInButton';

type WorkspaceAppTab = 'sheets' | 'calendar_tasks' | 'gmail_contacts' | 'docs_slides_keep' | 'forms_classroom';

type PendingWorkspaceMutation =
  | {
      kind: 'export_sheet';
      title: string;
      summary: string;
      spreadsheetId: string;
      spreadsheetTitle: string;
      sheetName: string;
      rows: Array<Array<string | number>>;
    }
  | {
      kind: 'create_event';
      title: string;
      summary: string;
      eventSummary: string;
      description: string;
      startIso: string;
      endIso: string;
    }
  | {
      kind: 'create_task';
      title: string;
      summary: string;
      taskListId: string;
      taskTitle: string;
      notes: string;
    }
  | {
      kind: 'send_email';
      title: string;
      summary: string;
      to: string;
      subject: string;
      bodyText: string;
    }
  | {
      kind: 'create_contact';
      title: string;
      summary: string;
      givenName: string;
      email: string;
      phone: string;
    }
  | {
      kind: 'create_doc';
      title: string;
      summary: string;
      docTitle: string;
      initialText: string;
    }
  | {
      kind: 'create_slides';
      title: string;
      summary: string;
      deckTitle: string;
    }
  | {
      kind: 'create_form';
      title: string;
      summary: string;
      formTitle: string;
      questionTitle: string;
    }
  | {
      kind: 'post_announcement';
      title: string;
      summary: string;
      courseId: string;
      text: string;
    };

export function GoogleWorkspaceSuitePanel({ products = [] }: { products?: Product[] }) {
  const {
    firebaseUser,
    workspaceToken,
    needsWorkspaceAuth,
    authBusy,
    authError,
    sheetSyncLogs,
    signInGoogle,
    logSheetSync,
  } = useFirebase();

  const [appTab, setAppTab] = useState<WorkspaceAppTab>('sheets');
  const [busy, setBusy] = useState(false);
  const [panelError, setPanelError] = useState('');
  const [panelNotice, setPanelNotice] = useState('');
  const [pendingAction, setPendingAction] = useState<PendingWorkspaceMutation | null>(null);

  // 1. Sheets & Picker
  const [pickedDoc, setPickedDoc] = useState<GooglePickerPickedDoc | null>(null);
  const [metadata, setMetadata] = useState<SpreadsheetMetadata | null>(null);
  const [selectedTab, setSelectedTab] = useState('');
  const [sheetRows, setSheetRows] = useState<string[][]>([]);

  // 2. Calendar & Tasks
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[]>([]);
  const [evSummary, setEvSummary] = useState('Redbud International Export Lot Review');
  const [evDate, setEvDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [evTime, setEvTime] = useState('15:00');
  const [evDesc, setEvDesc] = useState('Inspect post-shipment export-grade lot allocation for Swapno Kutheir.');
  const [taskLists, setTaskLists] = useState<GoogleTaskList[]>([]);
  const [activeTaskListId, setActiveTaskListId] = useState('@default');
  const [tasks, setTasks] = useState<GoogleTaskItem[]>([]);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskNotes, setTaskNotes] = useState('');

  // 3. Gmail & Contacts
  const [gmailMessages, setGmailMessages] = useState<GmailMessageSummary[]>([]);
  const [mailTo, setMailTo] = useState('');
  const [mailSubject, setMailSubject] = useState('');
  const [mailBody, setMailBody] = useState('');
  const [contacts, setContacts] = useState<GoogleContactItem[]>([]);
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');

  // 4. Docs, Slides & Keep
  const [driveDocs, setDriveDocs] = useState<DriveFileSummary[]>([]);
  const [docTitle, setDocTitle] = useState('Redbud Export Surplus Quality Sheet');
  const [docBody, setDocBody] = useState(
    'Manufactured by Redbud International for overseas export buyers. Excess first-grade pieces are released locally by Swapno Kutheir after shipment without exposing restricted foreign brand labels.'
  );
  const [lastCreatedDoc, setLastCreatedDoc] = useState<GoogleDocSummary | null>(null);
  const [slidesTitle, setSlidesTitle] = useState('Swapno Kutheir × Redbud Export Lookbook');
  const [lastCreatedSlides, setLastCreatedSlides] = useState<GoogleSlidesSummary | null>(null);
  const [keepNotice, setKeepNotice] = useState<string>('');

  // 5. Forms & Classroom
  const [formTitle, setFormTitle] = useState('Swapno Kutheir VIP Sizing & Fabric Feedback');
  const [formQuestion, setFormQuestion] = useState('Preferred fabric GSM & chest size (M / L / XL / XXL)?');
  const [createdForm, setCreatedForm] = useState<GoogleFormSummary | null>(null);
  const [formResponses, setFormResponses] = useState<Array<{ responseId: string; createTime: string }>>([]);
  const [courses, setCourses] = useState<ClassroomCourse[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState('');
  const [announcements, setAnnouncements] = useState<ClassroomAnnouncement[]>([]);
  const [announcementText, setAnnouncementText] = useState('');

  const ensureToken = async (): Promise<string | null> => {
    setPanelError('');
    if (workspaceToken) return workspaceToken;
    const tok = await signInGoogle(true);
    return tok;
  };

  const handleLoadTabValues = async (
    spreadsheetId: string,
    spreadsheetTitle: string,
    tabName: string,
    token: string
  ) => {
    setBusy(true);
    setPanelError('');
    try {
      const rows = await fetchSheetValues(spreadsheetId, tabName, token);
      setSheetRows(rows);
      setPanelNotice(`Loaded ${rows.length} row(s) from "${tabName}".`);
      await logSheetSync({
        spreadsheetId,
        spreadsheetTitle,
        sheetName: tabName,
        direction: 'read',
        rowCount: rows.length,
      });
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Unable to read Google Sheet values.');
    } finally {
      setBusy(false);
    }
  };

  const handlePickSpreadsheet = async () => {
    setPanelNotice('');
    const token = await ensureToken();
    if (!token) return;
    setBusy(true);
    try {
      const picked = await openGoogleSpreadsheetPicker(token);
      if (!picked) {
        setBusy(false);
        return;
      }
      setPickedDoc(picked);
      const meta = await fetchSpreadsheetMetadata(picked.id, token);
      setMetadata(meta);
      const firstTab = meta.sheets[0]?.title || '';
      setSelectedTab(firstTab);
      if (firstTab) {
        await handleLoadTabValues(meta.spreadsheetId, meta.title, firstTab, token);
      } else {
        setSheetRows([]);
        setPanelNotice(`Selected "${meta.title}", which has no tabs yet.`);
      }
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Google Picker or Sheets request failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmMutation = async () => {
    if (!pendingAction) return;
    const token = await ensureToken();
    if (!token) return;
    setBusy(true);
    setPanelError('');
    setPanelNotice('');
    try {
      switch (pendingAction.kind) {
        case 'export_sheet': {
          const result = await appendSheetValues(
            pendingAction.spreadsheetId,
            pendingAction.sheetName,
            pendingAction.rows,
            token
          );
          await logSheetSync({
            spreadsheetId: pendingAction.spreadsheetId,
            spreadsheetTitle: pendingAction.spreadsheetTitle,
            sheetName: pendingAction.sheetName,
            direction: 'export_catalogue',
            rowCount: result.updatedRows,
          });
          setSheetRows(
            await fetchSheetValues(pendingAction.spreadsheetId, pendingAction.sheetName, token)
          );
          setPanelNotice(
            `Appended ${result.updatedRows} row(s) to "${pendingAction.spreadsheetTitle}" (${pendingAction.sheetName}).`
          );
          break;
        }
        case 'create_event': {
          const created = await createCalendarEvent(token, {
            summary: pendingAction.eventSummary,
            description: pendingAction.description,
            startIso: pendingAction.startIso,
            endIso: pendingAction.endIso,
          });
          setCalendarEvents((prev) => [created, ...prev]);
          setPanelNotice(`Created Calendar event "${created.summary}".`);
          break;
        }
        case 'create_task': {
          const created = await createGoogleTask(token, pendingAction.taskListId, {
            title: pendingAction.taskTitle,
            notes: pendingAction.notes,
          });
          setTasks((prev) => [created, ...prev]);
          setTaskTitle('');
          setTaskNotes('');
          setPanelNotice(`Created Google Task "${created.title}".`);
          break;
        }
        case 'send_email': {
          const sent = await sendGmailMessage(token, {
            to: pendingAction.to,
            subject: pendingAction.subject,
            bodyText: pendingAction.bodyText,
          });
          setMailTo('');
          setMailSubject('');
          setMailBody('');
          setPanelNotice(`Sent email via Gmail (Message ID: ${sent.id}).`);
          break;
        }
        case 'create_contact': {
          const created = await createGoogleContact(token, {
            givenName: pendingAction.givenName,
            email: pendingAction.email || undefined,
            phone: pendingAction.phone || undefined,
          });
          setContacts((prev) => [created, ...prev]);
          setContactName('');
          setContactEmail('');
          setContactPhone('');
          setPanelNotice(`Added "${created.name}" to Google Contacts.`);
          break;
        }
        case 'create_doc': {
          const created = await createGoogleDoc(token, {
            title: pendingAction.docTitle,
            initialText: pendingAction.initialText,
          });
          setLastCreatedDoc(created);
          setPanelNotice(`Created Google Doc "${created.title}" (ID: ${created.documentId}).`);
          break;
        }
        case 'create_slides': {
          const created = await createGooglePresentation(token, pendingAction.deckTitle);
          setLastCreatedSlides(created);
          setPanelNotice(`Created Google Slides presentation "${created.title}".`);
          break;
        }
        case 'create_form': {
          const created = await createGoogleForm(token, {
            title: pendingAction.formTitle,
            questionTitle: pendingAction.questionTitle,
          });
          setCreatedForm(created);
          setPanelNotice(`Created Google Form "${created.title}".`);
          break;
        }
        case 'post_announcement': {
          const posted = await postCourseAnnouncement(
            token,
            pendingAction.courseId,
            pendingAction.text
          );
          setAnnouncements((prev) => [posted, ...prev]);
          setAnnouncementText('');
          setPanelNotice('Posted announcement to Google Classroom.');
          break;
        }
      }
      setPendingAction(null);
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Google Workspace action failed.');
    } finally {
      setBusy(false);
    }
  };

  const runRead = async (fn: (token: string) => Promise<void>) => {
    const token = await ensureToken();
    if (!token) return;
    setBusy(true);
    setPanelError('');
    try {
      await fn(token);
    } catch (err) {
      setPanelError(err instanceof Error ? err.message : 'Google Workspace request failed.');
    } finally {
      setBusy(false);
    }
  };

  const tabs: Array<{ id: WorkspaceAppTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'sheets', label: 'Sheets & Drive', icon: FileSpreadsheet },
    { id: 'calendar_tasks', label: 'Calendar & Tasks', icon: Calendar },
    { id: 'gmail_contacts', label: 'Gmail & Contacts', icon: Mail },
    { id: 'docs_slides_keep', label: 'Docs, Slides & Keep', icon: FileText },
    { id: 'forms_classroom', label: 'Forms & Classroom', icon: ClipboardList },
  ];

  return (
    <div className="space-y-4 text-xs">
      {/* Header + Auth Connection */}
      <div className="rounded-md border border-white/10 bg-[#0B0B0B] p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F5F0E7]">
              <FileSpreadsheet className="h-4 w-4 text-[#D8C6A5]" />
              Google Workspace Full Operations Suite
            </div>
            <p className="mt-1 text-[11px] text-[#C8B69E] leading-relaxed">
              Manage Sheets, Calendar, Tasks, Gmail, Contacts, Docs, Slides, Forms, and Classroom using memory-only OAuth tokens with mandatory confirmation before writes.
            </p>
          </div>
          {firebaseUser && workspaceToken && (
            <span className="font-mono-tabular text-[11px] text-emerald-400">
              OAuth Active: {firebaseUser.email}
            </span>
          )}
        </div>

        {needsWorkspaceAuth ? (
          <div className="space-y-2.5 pt-1">
            <p className="text-[11px] text-[#C8B69E]">
              {firebaseUser
                ? 'Your Workspace OAuth token cleared on reload. Re-authorize Google Workspace scopes for this session.'
                : 'Connect your Google account to unlock Calendar, Gmail, Docs, Slides, Tasks, Forms, Contacts, Classroom, and Sheets.'}
            </p>
            <GoogleSignInButton
              onClick={() => void signInGoogle(true)}
              disabled={authBusy}
              label={authBusy ? 'Connecting Google...' : 'Connect Google Workspace Suite'}
            />
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = appTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAppTab(t.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 font-medium transition-colors cursor-pointer ${
                    active
                      ? 'border-[#D8C6A5] bg-[#F5F0E7] text-[#0B0B0B]'
                      : 'border-white/12 bg-[#171717] text-[#C8B69E] hover:text-[#F5F0E7]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        )}

        {(authError || panelError) && (
          <div className="flex items-start gap-2 rounded border border-[#9E2A2B]/50 bg-[#9E2A2B]/15 p-3 text-[#F5F0E7]">
            <AlertCircle className="h-4 w-4 shrink-0 text-[#9E2A2B] mt-0.5" />
            <span>{authError || panelError}</span>
          </div>
        )}

        {panelNotice && (
          <div className="flex items-start gap-2 rounded border border-emerald-500/35 bg-emerald-500/10 p-3 text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{panelNotice}</span>
          </div>
        )}
      </div>

      {/* Mandatory Confirmation Dialog for ALL Google Workspace Mutating Actions */}
      {pendingAction && (
        <div
          className="rounded-md border border-[#D8C6A5] bg-[#171717] p-4 space-y-3"
          role="dialog"
          aria-modal="true"
        >
          <div className="text-sm font-semibold text-[#D8C6A5]">{pendingAction.title}</div>
          <p className="text-xs text-[#F5F0E7] leading-relaxed">{pendingAction.summary}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleConfirmMutation()}
              className="rounded-md bg-[#F5F0E7] px-4 py-1.5 font-semibold text-[#0B0B0B] hover:bg-[#D8C6A5] disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Executing...' : 'Confirm & Execute'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setPendingAction(null)}
              className="rounded-md border border-white/15 px-4 py-1.5 text-[#F5F0E7] hover:border-white/35 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* ==================== TAB 1: SHEETS & DRIVE ==================== */}
      {!needsWorkspaceAuth && appTab === 'sheets' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handlePickSpreadsheet()}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#F5F0E7] px-3.5 py-2 font-semibold text-[#0B0B0B] hover:bg-[#D8C6A5] disabled:opacity-50 cursor-pointer"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              {busy ? 'Loading...' : pickedDoc ? 'Pick Different Sheet' : 'Pick Spreadsheet from Drive'}
            </button>
            {metadata && selectedTab && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    workspaceToken &&
                    void handleLoadTabValues(
                      metadata.spreadsheetId,
                      metadata.title,
                      selectedTab,
                      workspaceToken
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/15 px-3 py-2 text-[#F5F0E7] hover:border-[#D8C6A5] cursor-pointer"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} /> Refresh Tab
                </button>
                {products.length > 0 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      const rows: Array<Array<string | number>> = [
                        ['SKU', 'Name', 'Category', 'Department', 'Price (BDT)', 'Stock Qty', 'Fabric'],
                        ...products.slice(0, 50).map((p) => [
                          p.sku,
                          p.name,
                          p.category,
                          p.department,
                          p.price_bdt,
                          p.stock_qty,
                          p.fabric,
                        ]),
                      ];
                      setPendingAction({
                        kind: 'export_sheet',
                        title: 'Confirm Google Sheets Export',
                        summary: `Append ${rows.length} row(s) (header + ${
                          rows.length - 1
                        } export-lot garments) to tab "${selectedTab}" in "${metadata.title}"?`,
                        spreadsheetId: metadata.spreadsheetId,
                        spreadsheetTitle: metadata.title,
                        sheetName: selectedTab,
                        rows,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#D8C6A5]/50 bg-[#D8C6A5]/15 px-3 py-2 font-medium text-[#D8C6A5] hover:bg-[#D8C6A5]/25 cursor-pointer"
                  >
                    <Upload className="h-3.5 w-3.5" /> Export Catalogue ({Math.min(products.length, 50)} SKUs)
                  </button>
                )}
              </>
            )}
          </div>

          {metadata && (
            <div className="rounded-md border border-white/10 bg-[#0B0B0B] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 pb-2">
                <div>
                  <div className="font-semibold text-[#F5F0E7]">{metadata.title}</div>
                  <div className="font-mono-tabular text-[10px] text-[#C8B69E]">
                    ID: {metadata.spreadsheetId}
                  </div>
                </div>
                {metadata.sheets.length > 0 && (
                  <select
                    value={selectedTab}
                    onChange={(e) => {
                      const nextTab = e.target.value;
                      setSelectedTab(nextTab);
                      if (workspaceToken && nextTab) {
                        void handleLoadTabValues(
                          metadata.spreadsheetId,
                          metadata.title,
                          nextTab,
                          workspaceToken
                        );
                      }
                    }}
                    className="rounded border border-white/15 bg-[#171717] px-2.5 py-1 text-xs text-[#F5F0E7]"
                  >
                    {metadata.sheets.map((s) => (
                      <option key={s.sheetId} value={s.title}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              {sheetRows.length === 0 ? (
                <p className="text-[11px] text-[#C8B69E]">No populated rows found in this tab.</p>
              ) : (
                <div className="max-h-56 overflow-auto rounded border border-white/8">
                  <table className="w-full text-left border-collapse text-[11px]">
                    <tbody>
                      {sheetRows.slice(0, 20).map((row, idx) => (
                        <tr
                          key={idx}
                          className={
                            idx === 0
                              ? 'bg-[#171717] font-semibold text-[#D8C6A5] border-b border-white/10'
                              : 'border-b border-white/5 text-[#F5F0E7]'
                          }
                        >
                          {row.slice(0, 8).map((cell, cIdx) => (
                            <td key={cIdx} className="px-2.5 py-1.5 whitespace-nowrap">
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {sheetSyncLogs.length > 0 && (
            <div className="rounded-md border border-white/10 bg-[#0B0B0B] p-4 space-y-2">
              <div className="text-[11px] uppercase tracking-wider text-[#D8C6A5] font-semibold">
                Cloud Sheet Sync Activity (Firestore)
              </div>
              {sheetSyncLogs.slice(0, 5).map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap justify-between gap-2 rounded border border-white/8 bg-[#171717] px-3 py-1.5 text-[11px] font-mono-tabular"
                >
                  <span className="text-[#F5F0E7]">
                    {log.spreadsheetTitle} · {log.sheetName}
                  </span>
                  <span className="text-[#D8C6A5]">
                    {log.direction} ({log.rowCount} rows)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: CALENDAR & TASKS ==================== */}
      {!needsWorkspaceAuth && appTab === 'calendar_tasks' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-md border border-white/10 bg-[#0B0B0B] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#F5F0E7]">
                <Calendar className="h-4 w-4 text-[#D8C6A5]" /> Google Calendar Events
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runRead(async (tok) => {
                    const items = await listCalendarEvents(tok);
                    setCalendarEvents(items);
                    setPanelNotice(`Loaded ${items.length} upcoming Calendar event(s).`);
                  })
                }
                className="rounded border border-white/15 px-2.5 py-1 text-[11px] hover:border-[#D8C6A5] cursor-pointer"
              >
                Load Events
              </button>
            </div>
            <div className="space-y-2 border-t border-white/10 pt-3">
              <input
                value={evSummary}
                onChange={(e) => setEvSummary(e.target.value)}
                placeholder="Event title"
                className="w-full rounded border border-white/12 bg-[#171717] px-2.5 py-1.5 text-[#F5F0E7]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={evDate}
                  onChange={(e) => setEvDate(e.target.value)}
                  className="rounded border border-white/12 bg-[#171717] px-2.5 py-1.5 text-[#F5F0E7]"
                />
                <input
                  type="time"
                  value={evTime}
                  onChange={(e) => setEvTime(e.target.value)}
                  className="rounded border border-white/12 bg-[#171717] px-2.5 py-1.5 text-[#F5F0E7]"
                />
              </div>
              <input
                value={evDesc}
                onChange={(e) => setEvDesc(e.target.value)}
                placeholder="Notes"
                className="w-full rounded border border-white/12 bg-[#171717] px-2.5 py-1.5 text-[#F5F0E7]"
              />
              <button
                type="button"
                disabled={busy || !evSummary.trim()}
                onClick={() => {
                  const startDate = new Date(`${evDate}T${evTime}:00`);
                  const endDate = new Date(startDate.getTime() + 60 * 60 * 1000);
                  setPendingAction({
                    kind: 'create_event',
                    title: 'Confirm Google Calendar Event Creation',
                    summary: `Schedule "${evSummary.trim()}" on primary Google Calendar at ${evDate} ${evTime}?`,
                    eventSummary: evSummary.trim(),
                    description: evDesc.trim(),
                    startIso: startDate.toISOString(),
                    endIso: endDate.toISOString(),
                  });
                }}
                className="rounded bg-[#F5F0E7] px-3 py-1.5 font-semibold text-[#0B0B0B] hover:bg-[#D8C6A5] cursor-pointer"
              >
                Schedule Event
              </button>
            </div>
            {calendarEvents.length > 0 && (
              <div className="space-y-1.5 max-h-44 overflow-y-auto pt-2">
                {calendarEvents.map((ev) => (
                  <div key={ev.id} className="rounded border border-white/8 bg-[#171717] px-3 py-2">
                    <div className="font-medium text-[#F5F0E7]">{ev.summary}</div>
                    <div className="font-mono-tabular text-[10px] text-[#D8C6A5]">
                      {ev.start.dateTime || ev.start.date}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-md border border-white/10 bg-[#0B0B0B] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#F5F0E7]">
                <CheckSquare className="h-4 w-4 text-[#D8C6A5]" /> Google Tasks
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runRead(async (tok) => {
                    const lists = await listTaskLists(tok);
                    setTaskLists(lists);
                    const listId = lists[0]?.id || '@default';
                    setActiveTaskListId(listId);
                    const loadedTasks = await listTasks(tok, listId);
                    setTasks(loadedTasks);
                    setPanelNotice(`Loaded ${loadedTasks.length} Google Task(s).`);
                  })
                }
                className="rounded border border-white/15 px-2.5 py-1 text-[11px] hover:border-[#D8C6A5] cursor-pointer"
              >
                Load Tasks
              </button>
            </div>
            {taskLists.length > 1 && (
              <select
                value={activeTaskListId}
                onChange={(e) => {
                  const id = e.target.value;
                  setActiveTaskListId(id);
                  void runRead(async (tok) => setTasks(await listTasks(tok, id)));
                }}
                className="w-full rounded border border-white/12 bg-[#171717] px-2.5 py-1.5 text-[#F5F0E7]"
              >
                {taskLists.map((tl) => (
                  <option key={tl.id} value={tl.id}>
                    {tl.title}
                  </option>
                ))}
              </select>
            )}
            <div className="space-y-2 border-t border-white/10 pt-3">
              <input
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="New task (e.g. Inspect Redbud container QC slip)"
                className="w-full rounded border border-white/12 bg-[#171717] px-2.5 py-1.5 text-[#F5F0E7]"
              />
              <input
                value={taskNotes}
                onChange={(e) => setTaskNotes(e.target.value)}
                placeholder="Task notes (optional)"
                className="w-full rounded border border-white/12 bg-[#171717] px-2.5 py-1.5 text-[#F5F0E7]"
              />
              <button
                type="button"
                disabled={busy || !taskTitle.trim()}
                onClick={() =>
                  setPendingAction({
                    kind: 'create_task',
                    title: 'Confirm Google Task Creation',
                    summary: `Create task "${taskTitle.trim()}" in Google Tasks?`,
                    taskListId: activeTaskListId,
                    taskTitle: taskTitle.trim(),
                    notes: taskNotes.trim(),
                  })
                }
                className="rounded bg-[#F5F0E7] px-3 py-1.5 font-semibold text-[#0B0B0B] hover:bg-[#D8C6A5] cursor-pointer"
              >
                Add Google Task
              </button>
            </div>
            {tasks.length > 0 && (
              <div className="space-y-1.5 max-h-44 overflow-y-auto pt-2">
                {tasks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() =>
                      void runRead(async (tok) => {
                        const updated = await toggleGoogleTaskCompleted(tok, activeTaskListId, t);
                        setTasks((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
                      })
                    }
                    className="w-full flex items-center justify-between rounded border border-white/8 bg-[#171717] px-3 py-2 text-left cursor-pointer"
                  >
                    <span className={t.status === 'completed' ? 'line-through text-[#C8B69E]' : 'text-[#F5F0E7]'}>
                      {t.title}
                    </span>
                    <span className="font-mono-tabular text-[10px] text-[#D8C6A5]">{t.status}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 3: GMAIL & CONTACTS ==================== */}
      {!needsWorkspaceAuth && appTab === 'gmail_contacts' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-md border border-white/10 bg-[#0B0B0B] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#F5F0E7]">
                <Mail className="h-4 w-4 text-[#D8C6A5]" /> Gmail Inbox &amp; Dispatch
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runRead(async (tok) => {
                    const msgs = await listGmailMessages(tok, 8);
                    setGmailMessages(msgs);
                    setPanelNotice(`Fetched ${msgs.length} recent Gmail message(s).`);
                  })
                }
                className="rounded border border-white/15 px-2.5 py-1 text-[11px] hover:border-[#D8C6A5] cursor-pointer"
              >
                Load Inbox
              </button>
            </div>
            <div className="space-y-2 border-t border-white/10 pt-3">
              <input
                type="email"
                value={mailTo}
                onChange={(e) => setMailTo(e.target.value)}
                placeholder="Recipient email"
                className="w-full rounded border border-white/12 bg-[#171717] px-2.5 py-1.5 text-[#F5F0E7]"
              />
              <input
                value={mailSubject}
                onChange={(e) => setMailSubject(e.target.value)}
                placeholder="Subject (UTF-8 supported)"
                className="w-full rounded border border-white/12 bg-[#171717] px-2.5 py-1.5 text-[#F5F0E7]"
              />
              <textarea
                rows={3}
                value={mailBody}
                onChange={(e) => setMailBody(e.target.value)}
                placeholder="Message body (never disclose restricted foreign buyer brand names)..."
                className="w-full rounded border border-white/12 bg-[#171717] px-2.5 py-1.5 text-[#F5F0E7]"
              />
              <button
                type="button"
                disabled={busy || !mailTo.trim() || !mailSubject.trim() || !mailBody.trim()}
                onClick={() =>
                  setPendingAction({
                    kind: 'send_email',
                    title: 'Confirm Sending Email via Gmail',
                    summary: `Send email to "${mailTo.trim()}" with subject "${mailSubject.trim()}" from your connected Gmail account?`,
                    to: mailTo.trim(),
                    subject: mailSubject.trim(),
                    bodyText: mailBody.trim(),
                  })
                }
                className="inline-flex items-center gap-1.5 rounded bg-[#F5F0E7] px-3 py-1.5 font-semibold text-[#0B0B0B] hover:bg-[#D8C6A5] cursor-pointer"
              >
                <Send className="h-3 w-3" /> Send via Gmail
              </button>
            </div>
            {gmailMessages.length > 0 && (
              <div className="space-y-1.5 max-h-44 overflow-y-auto pt-2">
                {gmailMessages.map((m) => (
                  <div key={m.id} className="rounded border border-white/8 bg-[#171717] p-2.5 space-y-0.5">
                    <div className="font-semibold text-[#F5F0E7] truncate">{m.subject}</div>
                    <div className="text-[10px] text-[#D8C6A5] truncate">{m.from}</div>
                    <div className="text-[10px] text-[#C8B69E] line-clamp-2">{m.snippet}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-md border border-white/10 bg-[#0B0B0B] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#F5F0E7]">
                <Users className="h-4 w-4 text-[#D8C6A5]" /> Google Contacts
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runRead(async (tok) => {
                    const list = await listContacts(tok);
                    setContacts(list);
                    setPanelNotice(`Loaded ${list.length} contact(s) from Google Contacts.`);
                  })
                }
                className="rounded border border-white/15 px-2.5 py-1 text-[11px] hover:border-[#D8C6A5] cursor-pointer"
              >
                Load Contacts
              </button>
            </div>
            <div className="space-y-2 border-t border-white/10 pt-3">
              <input
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Full name"
                className="w-full rounded border border-white/12 bg-[#171717] px-2.5 py-1.5 text-[#F5F0E7]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="Email"
                  className="rounded border border-white/12 bg-[#171717] px-2.5 py-1.5 text-[#F5F0E7]"
                />
                <input
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="Phone"
                  className="rounded border border-white/12 bg-[#171717] px-2.5 py-1.5 text-[#F5F0E7]"
                />
              </div>
              <button
                type="button"
                disabled={busy || !contactName.trim()}
                onClick={() =>
                  setPendingAction({
                    kind: 'create_contact',
                    title: 'Confirm Google Contact Creation',
                    summary: `Add contact "${contactName.trim()}" (${contactEmail || contactPhone || 'no email/phone'}) to Google Contacts?`,
                    givenName: contactName.trim(),
                    email: contactEmail.trim(),
                    phone: contactPhone.trim(),
                  })
                }
                className="rounded bg-[#F5F0E7] px-3 py-1.5 font-semibold text-[#0B0B0B] hover:bg-[#D8C6A5] cursor-pointer"
              >
                Add Contact
              </button>
            </div>
            {contacts.length > 0 && (
              <div className="space-y-1.5 max-h-44 overflow-y-auto pt-2">
                {contacts.map((c) => (
                  <div key={c.resourceName} className="flex justify-between rounded border border-white/8 bg-[#171717] px-3 py-2">
                    <span className="font-medium text-[#F5F0E7]">{c.name}</span>
                    <span className="text-[10px] font-mono-tabular text-[#D8C6A5]">
                      {c.phone || c.email || '—'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 4: DOCS, SLIDES & KEEP ==================== */}
      {!needsWorkspaceAuth && appTab === 'docs_slides_keep' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-md border border-white/10 bg-[#0B0B0B] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#F5F0E7]">
                  <FileText className="h-4 w-4 text-[#D8C6A5]" /> Google Docs
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runRead(async (tok) => {
                      const files = await listDriveFiles(tok, 'application/vnd.google-apps.document');
                      setDriveDocs(files);
                      setPanelNotice(`Found ${files.length} recent Google Doc(s) in Drive.`);
                    })
                  }
                  className="rounded border border-white/15 px-2.5 py-1 text-[11px] hover:border-[#D8C6A5] cursor-pointer"
                >
                  List Recent Docs
                </button>
              </div>
              <input
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="Google Doc title"
                className="w-full rounded border border-white/12 bg-[#171717] px-2.5 py-1.5 text-[#F5F0E7]"
              />
              <textarea
                rows={3}
                value={docBody}
                onChange={(e) => setDocBody(e.target.value)}
                className="w-full rounded border border-white/12 bg-[#171717] px-2.5 py-1.5 text-[#F5F0E7]"
              />
              <button
                type="button"
                disabled={busy || !docTitle.trim()}
                onClick={() =>
                  setPendingAction({
                    kind: 'create_doc',
                    title: 'Confirm Google Doc Creation',
                    summary: `Create a new Google Doc titled "${docTitle.trim()}" in your Google Drive?`,
                    docTitle: docTitle.trim(),
                    initialText: docBody.trim(),
                  })
                }
                className="rounded bg-[#F5F0E7] px-3 py-1.5 font-semibold text-[#0B0B0B] hover:bg-[#D8C6A5] cursor-pointer"
              >
                Create Google Doc
              </button>
              {lastCreatedDoc && (
                <div className="rounded border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-[11px] text-emerald-200">
                  Created Doc ID: <code className="font-mono-tabular">{lastCreatedDoc.documentId}</code>
                </div>
              )}
              {driveDocs.length > 0 && (
                <div className="space-y-1 max-h-32 overflow-y-auto">
                  {driveDocs.map((f) => (
                    <div key={f.id} className="flex justify-between rounded border border-white/8 bg-[#171717] px-2.5 py-1.5">
                      <span className="truncate text-[#F5F0E7]">{f.name}</span>
                      <span className="font-mono-tabular text-[10px] text-[#C8B69E]">{f.id.slice(0, 12)}…</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-4">
              <div className="rounded-md border border-white/10 bg-[#0B0B0B] p-4 space-y-3">
                <div className="flex items-center gap-1.5 font-semibold text-[#F5F0E7]">
                  <Presentation className="h-4 w-4 text-[#D8C6A5]" /> Google Slides
                </div>
                <input
                  value={slidesTitle}
                  onChange={(e) => setSlidesTitle(e.target.value)}
                  placeholder="Presentation title"
                  className="w-full rounded border border-white/12 bg-[#171717] px-2.5 py-1.5 text-[#F5F0E7]"
                />
                <button
                  type="button"
                  disabled={busy || !slidesTitle.trim()}
                  onClick={() =>
                    setPendingAction({
                      kind: 'create_slides',
                      title: 'Confirm Google Slides Presentation',
                      summary: `Create a new Google Slides deck titled "${slidesTitle.trim()}" in Google Drive?`,
                      deckTitle: slidesTitle.trim(),
                    })
                  }
                  className="rounded bg-[#F5F0E7] px-3 py-1.5 font-semibold text-[#0B0B0B] hover:bg-[#D8C6A5] cursor-pointer"
                >
                  Create Slides Deck
                </button>
                {lastCreatedSlides && (
                  <div className="rounded border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-[11px] text-emerald-200">
                    Created Presentation ID: <code className="font-mono-tabular">{lastCreatedSlides.presentationId}</code>
                  </div>
                )}
              </div>

              <div className="rounded-md border border-[#D8C6A5]/30 bg-[#0B0B0B] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#D8C6A5]">
                    <StickyNote className="h-4 w-4" /> Google Keep (Enterprise Status)
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runRead(async (tok) => {
                        const notes = await fetchKeepNotes(tok);
                        setKeepNotice(`Loaded ${notes.length} Keep note(s).`);
                      })
                    }
                    className="rounded border border-white/15 px-2.5 py-1 text-[11px] hover:border-[#D8C6A5] cursor-pointer"
                  >
                    Check Keep Access
                  </button>
                </div>
                <p className="text-[11px] text-[#C8B69E] leading-relaxed">
                  Google Keep API restricts OAuth access to Google Workspace Enterprise accounts with Domain-Wide Delegation. Standard consumer Google sign-in omits Keep scopes so sign-in succeeds cleanly — use <strong>Google Docs</strong> or <strong>Google Tasks</strong> above for notes and action checklists.
                </p>
                {keepNotice && <div className="text-[11px] text-[#D8C6A5]">{keepNotice}</div>}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 5: FORMS & CLASSROOM ==================== */}
      {!needsWorkspaceAuth && appTab === 'forms_classroom' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-md border border-white/10 bg-[#0B0B0B] p-4 space-y-3">
            <div className="flex items-center gap-1.5 font-semibold text-[#F5F0E7]">
              <ClipboardList className="h-4 w-4 text-[#D8C6A5]" /> Google Forms Survey Builder
            </div>
            <input
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder="Form title"
              className="w-full rounded border border-white/12 bg-[#171717] px-2.5 py-1.5 text-[#F5F0E7]"
            />
            <input
              value={formQuestion}
              onChange={(e) => setFormQuestion(e.target.value)}
              placeholder="Initial required question"
              className="w-full rounded border border-white/12 bg-[#171717] px-2.5 py-1.5 text-[#F5F0E7]"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy || !formTitle.trim()}
                onClick={() =>
                  setPendingAction({
                    kind: 'create_form',
                    title: 'Confirm Google Form Creation',
                    summary: `Create Google Form "${formTitle.trim()}" with first question "${formQuestion.trim()}"?`,
                    formTitle: formTitle.trim(),
                    questionTitle: formQuestion.trim(),
                  })
                }
                className="rounded bg-[#F5F0E7] px-3 py-1.5 font-semibold text-[#0B0B0B] hover:bg-[#D8C6A5] cursor-pointer"
              >
                Create Google Form
              </button>
              {createdForm && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runRead(async (tok) => {
                      const resps = await listFormResponses(tok, createdForm.formId);
                      setFormResponses(resps);
                      setPanelNotice(`Fetched ${resps.length} response(s) for form "${createdForm.title}".`);
                    })
                  }
                  className="rounded border border-white/15 px-3 py-1.5 text-[#F5F0E7] hover:border-[#D8C6A5] cursor-pointer"
                >
                  Check Responses ({formResponses.length})
                </button>
              )}
            </div>
            {createdForm && (
              <div className="rounded border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-[11px] text-emerald-200 space-y-1">
                <div>Form ID: <code className="font-mono-tabular">{createdForm.formId}</code></div>
                {createdForm.responderUri && (
                  <div className="break-all text-[#D8C6A5]">Share Link: {createdForm.responderUri}</div>
                )}
              </div>
            )}
          </div>

          <div className="rounded-md border border-white/10 bg-[#0B0B0B] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#F5F0E7]">
                <GraduationCap className="h-4 w-4 text-[#D8C6A5]" /> Google Classroom
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void runRead(async (tok) => {
                    const list = await listClassroomCourses(tok);
                    setCourses(list);
                    if (list[0]?.id) {
                      setSelectedCourseId(list[0].id);
                      setAnnouncements(await listCourseAnnouncements(tok, list[0].id));
                    }
                    setPanelNotice(`Loaded ${list.length} Google Classroom course(s).`);
                  })
                }
                className="rounded border border-white/15 px-2.5 py-1 text-[11px] hover:border-[#D8C6A5] cursor-pointer"
              >
                Load Courses
              </button>
            </div>
            {courses.length > 0 && (
              <>
                <select
                  value={selectedCourseId}
                  onChange={(e) => {
                    const cid = e.target.value;
                    setSelectedCourseId(cid);
                    void runRead(async (tok) => setAnnouncements(await listCourseAnnouncements(tok, cid)));
                  }}
                  className="w-full rounded border border-white/12 bg-[#171717] px-2.5 py-1.5 text-[#F5F0E7]"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.section ? `(${c.section})` : ''}
                    </option>
                  ))}
                </select>
                <div className="flex gap-2">
                  <input
                    value={announcementText}
                    onChange={(e) => setAnnouncementText(e.target.value)}
                    placeholder="Staff training / QC update announcement..."
                    className="flex-1 rounded border border-white/12 bg-[#171717] px-2.5 py-1.5 text-[#F5F0E7]"
                  />
                  <button
                    type="button"
                    disabled={busy || !selectedCourseId || !announcementText.trim()}
                    onClick={() =>
                      setPendingAction({
                        kind: 'post_announcement',
                        title: 'Confirm Google Classroom Announcement',
                        summary: `Post announcement "${announcementText.trim()}" to the selected Google Classroom course?`,
                        courseId: selectedCourseId,
                        text: announcementText.trim(),
                      })
                    }
                    className="rounded bg-[#F5F0E7] px-3 py-1.5 font-semibold text-[#0B0B0B] hover:bg-[#D8C6A5] cursor-pointer"
                  >
                    Post
                  </button>
                </div>
                {announcements.length > 0 && (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {announcements.map((a) => (
                      <div key={a.id} className="rounded border border-white/8 bg-[#171717] px-3 py-2 text-[#F5F0E7]">
                        {a.text}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

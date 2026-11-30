import { DICTS } from '../i18n';
import { currentProject, getState, setState, updateProject, type AiFile, type ChatMsg } from '../store';
import { applyActions, callAI, systemPrompt } from './claude';

/** Sends a message to the assistant for the open project, applies any changes, and stores the reply. */
export async function ask(text: string, files: AiFile[] = []): Promise<void> {
  const s = getState();
  const p = currentProject(s);
  if (!p) return;
  const t = DICTS[s.lang];
  const push = (m: ChatMsg) => setState((x) => ({ chats: { ...x.chats, [p.id]: [...(x.chats[p.id] ?? []), m] } }));
  push({ role: 'user', text, files });
  setState({ aiBusy: true });
  setState({ tab: 'ai' });
  if (!s.apiKey) {
    push({ role: 'assistant', text: t.ai.needKey, error: true });
    setState({ aiBusy: false });
    return;
  }
  try {
    // Keep the last 12 turns; only the newest message carries attachments (to keep requests small).
    const history = (getState().chats[p.id] ?? []).filter((m) => !m.error).slice(-12);
    const msgs = history.map((m, i) => (i === history.length - 1 ? m : { ...m, files: undefined }));
    if (msgs[0]?.role === 'assistant') msgs.shift();
    const reply = await callAI(s.provider, { key: s.apiKey, model: s.model, system: systemPrompt(currentProject()!, s.settings, s.lang), messages: msgs, maxTokens: 6000 });
    const next = applyActions(currentProject()!, reply);
    if (next) updateProject(() => next);
    push({ role: 'assistant', text: reply, applied: !!next });
  } catch (e) {
    push({ role: 'assistant', text: `${t.ai.error}: ${e instanceof Error ? e.message : String(e)}`, error: true });
  } finally {
    setState({ aiBusy: false });
  }
}

'use client';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { useFormat, useSession } from '@/app/providers';
import { Dialog } from '@/components/dialogs';
import { BlobImage } from '@/components/photo-slots';
import { Button, Field, Input, Notice, Select, Textarea } from '@/components/ui';
import { errorCode, errorText } from '@/lib/errors';
import { preparePhoto, toBase64 } from '@/lib/images';
import { advancedFeatures, assist } from '@/lib/market';
import { partGroups } from '@/lib/parts';
import { flag, txt } from '@/lib/row';

export type Suggestion = { text?: string; name?: string; part_number?: string; specifications?: string; group?: string };
export const useAdvanced = () => {
  const { active } = useSession();
  return useQuery({ queryKey: ['advanced'], queryFn: advancedFeatures, enabled: Boolean(active), staleTime: 5 * 60_000 });
};

/** Optional help from a photo or a short recording. Nothing is sent before the person agrees, and they edit the result first. */
export function PartAssistance({ photo, disabled, onApply }: { photo?: Blob | undefined; disabled?: boolean; onApply: (kind: 'image' | 'voice', result: Suggestion) => void }) {
  const f = useFormat();
  const { t } = f;
  const flags = useAdvanced().data;
  const picker = useRef<HTMLInputElement>(null);
  const [consent, setConsent] = useState<Blob | null>(null);
  const [voice, setVoice] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [review, setReview] = useState<{ kind: 'image' | 'voice'; result: Suggestion; alternatives: string } | null>(null);
  const image = flag(flags, 'image_recognition');
  const speech = flag(flags, 'voice_search');
  if (!image && !speech) return null;
  const explain = (e: unknown) => ({
    AI_RATE_LIMIT: t('وصلت لحد المحاولات. جرّب بعدين.', 'You reached the limit. Try again later.'),
    AI_NO_RESULT: t('مفيش تفاصيل واضحة. جرّب تسجيل أو صورة أوضح.', 'No usable result. Try a clearer photo or recording.'),
    AI_INVALID_MEDIA: t('مقدرناش نفتح الملف. جرّب صورة أو تسجيل تاني.', 'The file could not be read. Try another photo or recording.'),
    AI_UNAVAILABLE: t('المساعدة مش شغّالة دلوقتي. ممكن تكتب التفاصيل بنفسك.', 'This tool is not available right now. You can type the details yourself.'),
    AI_DISABLED: t('المساعدة مش شغّالة دلوقتي. ممكن تكتب التفاصيل بنفسك.', 'This tool is not available right now. You can type the details yourself.'),
  } as Record<string, string>)[errorCode(e)] ?? errorText(f, e);
  const send = async (kind: 'image' | 'voice', media: Blob) => {
    setConsent(null); setVoice(false); setBusy(true); setError(null);
    try {
      const row = await assist(kind, f.locale, await toBase64(media));
      setReview({ kind, alternatives: txt(row, 'alternatives'), result: kind === 'voice' ? { text: txt(row, 'text') } : { name: txt(row, 'name'), part_number: txt(row, 'part_number'), specifications: txt(row, 'specifications'), group: txt(row, 'group') } });
    } catch (e) { setError(explain(e)); } finally { setBusy(false); }
  };
  const off = busy || disabled;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {image && <Button variant="outline" icon="imageSearch" busy={busy} disabled={off} onClick={() => (photo ? setConsent(photo) : picker.current?.click())}>{t('حلّل صورة القطعة', 'Analyze part photo')}</Button>}
        {speech && <Button variant="outline" icon="mic" disabled={off} onClick={() => setVoice(true)}>{t('وصف بالصوت', 'Describe by voice')}</Button>}
      </div>
      <input ref={picker} type="file" accept="image/*" hidden onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; if (file) preparePhoto(file).then(setConsent, (x) => setError(explain(x))); }} />
      {error && <Notice tone="danger">{error}</Notice>}
      {consent && (
        <Dialog open onClose={() => setConsent(null)} title={t('تحليل صورة القطعة', 'Analyze part photo')} footer={<><Button variant="ghost" onClick={() => setConsent(null)}>{t('إلغاء', 'Cancel')}</Button><Button onClick={() => void send('image', consent)}>{t('ابعت للتحليل', 'Send for analysis')}</Button></>}>
          <BlobImage file={consent} className="mx-auto h-40 rounded-control object-contain" />
          <p className="mt-3 text-[14.5px]">{t('هنبعت الصورة لخدمة خارجية علشان تقترح تفاصيل القطعة. اختار صورة خالية من بياناتك الشخصية.', 'The photo will be sent to an external service for suggestions. Choose a photo without personal information.')}</p>
        </Dialog>
      )}
      {voice && <VoiceDialog onClose={() => setVoice(false)} onDone={(wav) => void send('voice', wav)} />}
      {review && <ReviewDialog {...review} onClose={() => setReview(null)} onUse={(result) => { setReview(null); onApply(review.kind, result); }} />}
    </div>
  );
}

function ReviewDialog({ kind, result, alternatives, onClose, onUse }: { kind: 'image' | 'voice'; result: Suggestion; alternatives: string; onClose: () => void; onUse: (result: Suggestion) => void }) {
  const f = useFormat();
  const { t } = f;
  const [value, setValue] = useState(result);
  const set = (key: keyof Suggestion) => (e: { target: { value: string } }) => setValue({ ...value, [key]: e.target.value });
  const voice = kind === 'voice';
  return (
    <Dialog open onClose={onClose} title={voice ? t('راجع الكلام المكتوب', 'Check the written text') : t('راجع الاقتراحات', 'Check the suggestions')} description={t('راجع وعدّل التفاصيل. هنملأ الخانات الفاضية بس.', 'Review and edit the details. Only empty fields will be filled.')}
      footer={<><Button variant="ghost" onClick={onClose}>{t('تجاهل', 'Discard')}</Button><Button onClick={() => onUse(value)}>{t('استخدم التفاصيل', 'Use details')}</Button></>}>
      <div className="space-y-4">
        {voice ? (
          <Field label={t('الوصف المكتوب', 'Transcript')}><Textarea rows={4} maxLength={1000} value={value.text} onChange={set('text')} /></Field>
        ) : (
          <>
            <Field label={t('نوع القطعة', 'Part type')}>
              <Select value={partGroups.some((g) => g === value.group) ? value.group : ''} onChange={set('group')}>
                <option value="">{t('بدون اقتراح', 'No suggestion')}</option>
                {partGroups.map((g) => <option key={g} value={g}>{f.choice(g)}</option>)}
              </Select>
            </Field>
            <Field label={t('اسم القطعة', 'Part name')}><Input maxLength={120} value={value.name} onChange={set('name')} /></Field>
            <Field label={t('رقم القطعة الظاهر', 'Visible part number')}><Input maxLength={80} value={value.part_number} onChange={set('part_number')} /></Field>
            <Field label={t('مواصفات مرئية محتملة', 'Possible visible specifications')}><Textarea rows={3} maxLength={1000} value={value.specifications} onChange={set('specifications')} /></Field>
          </>
        )}
        {alternatives && <Notice tone="warning" title={t(`بدائل للبحث فقط · ${alternatives}`, `Alternatives to check · ${alternatives}`)}>{t('اتأكد من رقم القطعة والتوافق مع المحل أو ميكانيكي قبل الشراء.', 'Verify the part number and fitment with a merchant or mechanic before buying.')}</Notice>}
      </div>
    </Dialog>
  );
}

const seconds = 20;
const rate = 16_000;
/** 16 kHz mono 16-bit WAV, the format the service expects. */
export function voiceWav(chunks: Float32Array[], from: number): Blob | null {
  const all = new Float32Array(chunks.reduce((sum, c) => sum + c.length, 0));
  let at = 0;
  for (const chunk of chunks) { all.set(chunk, at); at += chunk.length; }
  const step = from / rate;
  const length = Math.min(Math.floor(all.length / step), seconds * rate);
  if (length < rate / 10) return null;
  const view = new DataView(new ArrayBuffer(44 + length * 2));
  const text = (offset: number, value: string) => [...value].forEach((c, i) => view.setUint8(offset + i, c.charCodeAt(0)));
  text(0, 'RIFF'); text(8, 'WAVEfmt '); text(36, 'data');
  view.setUint32(4, 36 + length * 2, true); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true); view.setUint32(40, length * 2, true);
  for (let i = 0; i < length; i++) {
    const start = Math.floor(i * step);
    const end = Math.max(start + 1, Math.floor((i + 1) * step));
    let sum = 0;
    for (let j = start; j < end; j++) sum += all[j] ?? 0;
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sum / (end - start))) * 0x7fff, true);
  }
  return new Blob([view.buffer], { type: 'audio/wav' });
}

function VoiceDialog({ onClose, onDone }: { onClose: () => void; onDone: (wav: Blob) => void }) {
  const { t, n } = useFormat();
  const [state, setState] = useState<'idle' | 'starting' | 'recording' | 'ready' | 'denied' | 'failed'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [wav, setWav] = useState<Blob | null>(null);
  const live = useRef<{ stop: (keep: boolean) => void } | null>(null);
  useEffect(() => () => live.current?.stop(false), []);
  const start = async () => {
    setState('starting'); setWav(null); setElapsed(0);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
    } catch (error) {
      return setState((error as Error).name === 'NotAllowedError' ? 'denied' : 'failed');
    }
    try {
      const audio = new AudioContext();
      await audio.audioWorklet.addModule('/recorder.js');
      const chunks: Float32Array[] = [];
      const node = new AudioWorkletNode(audio, 'fen-recorder', { numberOfOutputs: 0 });
      node.port.onmessage = (e: MessageEvent<Float32Array>) => chunks.push(e.data);
      audio.createMediaStreamSource(stream).connect(node);
      let passed = 0;
      const stop = (keep: boolean) => {
        clearInterval(clock);
        live.current = null;
        stream.getTracks().forEach((track) => track.stop());
        const result = keep ? voiceWav(chunks, audio.sampleRate) : null;
        void audio.close();
        if (keep) { setWav(result); setState(result ? 'ready' : 'failed'); }
      };
      const clock = setInterval(() => { setElapsed(++passed); if (passed >= seconds) stop(true); }, 1000);
      live.current = { stop };
      setState('recording');
    } catch {
      stream.getTracks().forEach((track) => track.stop());
      setState('failed');
    }
  };
  return (
    <Dialog open onClose={onClose} icon="mic" title={t('وصف بالصوت', 'Describe the part by voice')} footer={
      <>
        <Button variant="ghost" onClick={onClose}>{t('إلغاء', 'Cancel')}</Button>
        {state === 'recording' ? <Button variant="outline" icon="pause" onClick={() => live.current?.stop(true)}>{t('إيقاف', 'Stop recording')}</Button> : <Button variant={wav ? 'outline' : 'primary'} busy={state === 'starting'} onClick={() => void start()}>{wav ? t('سجّل تاني', 'Record again') : t('ابدأ التسجيل', 'Start recording')}</Button>}
        {wav && <Button onClick={() => onDone(wav)}>{t('حوّل لنص', 'Transcribe')}</Button>}
      </>
    }>
      <p className="text-[14.5px]">{n(t('سجّل حتى 20 ثانية. عند الضغط على «حوّل لنص»، هنبعت التسجيل لخدمة تحويل الصوت الخارجية. تقدر تعدّل النص قبل استخدامه.', 'Record up to 20 seconds. Transcribe sends the audio to an external transcription service. You can edit the transcript before using it.'))}</p>
      <div aria-live="polite" className="mt-3 font-semibold text-primary">
        {state === 'recording' && n(t(`بيسجّل… ${elapsed} / ${seconds}`, `Recording… ${elapsed} / ${seconds}`))}
        {state === 'ready' && t('التسجيل جاهز.', 'Recording ready.')}
      </div>
      {state === 'denied' && <Notice tone="danger">{t('اسمح باستخدام الميكروفون أو اكتب وصفك.', 'Allow microphone access or type your description.')}</Notice>}
      {state === 'failed' && <Notice tone="danger">{t('تعذر التسجيل. جرّب تاني أو اكتب وصفك.', 'Could not record. Try again or type your description.')}</Notice>}
    </Dialog>
  );
}

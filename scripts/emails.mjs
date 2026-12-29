// Writes the account emails that Supabase sends: emails/*.html, one for each template in its dashboard, and the two pictures they show.
// usage: node scripts/emails.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import sharp from 'sharp';

const root = resolve(import.meta.dirname, '..');
const site = 'https://mawgoodfen-app.pages.dev';
const ink = '#14172a', muted = '#5b6072', line = '#e7e8ee', page = '#f1f2f6', night = '#0c111f', indigo = '#4f3fe0';
const font = "'Segoe UI',Tahoma,'Noto Sans Arabic',-apple-system,Roboto,Arial,sans-serif";

/** Each says what it is for, in Arabic first. "code" shows the digits, "button" a link. */
const emails = {
  'magic-link': {
    subject: '{{ .Token }} كود الدخول لموجود فين؟', title: 'كود الدخول بتاعك', en: 'Your sign-in code',
    text: 'اكتب الكود ده في الصفحة اللي طلبته منها عشان تدخل على حسابك.', enText: 'Enter this code on the page where you asked for it.', code: true,
    // The owner's earlier email kept the link from the admin's own address, which has to use the code.
    anywhere: true, link: ['أو ادخل من اللينك ده', 'Or sign in with this link'], linkFor: 'ne .Email "mwgodfen@gmail.com"',
    ignore: ['لو مش انت اللي طلبت الكود، تجاهل الرسالة. محدش هيقدر يدخل من غيره.', 'If you did not ask for this code, ignore this email. Nobody can sign in without it.'],
  },
  'confirm-signup': {
    subject: '{{ .Token }} كود تأكيد حسابك في موجود فين؟', title: 'أهلا بيك! أكد إيميلك', en: 'Welcome! Confirm your email',
    text: 'خطوة واحدة وحسابك يبقى جاهز. اكتب الكود ده في الصفحة اللي سجلت منها.', enText: 'One step left. Enter this code on the page where you signed up.', code: true,
    anywhere: true, link: ['أو أكد من اللينك ده', 'Or confirm with this link'],
    ignore: ['لو مش انت اللي عملت الحساب ده، تجاهل الرسالة ومش هيتفعل.', 'If you did not create this account, ignore this email and it will stay inactive.'],
  },
  'change-email': {
    subject: '{{ .Token }} كود تغيير إيميلك في موجود فين؟', title: 'أكد تغيير الإيميل', en: 'Confirm your email change',
    text: 'طلبت تغير إيميل حسابك. اكتب الكود ده عشان نكمل التغيير.', enText: 'You asked to change your account’s email. Enter this code to finish.', code: true,
    link: ['أو أكد من اللينك ده', 'Or confirm with this link'],
    ignore: ['لو مش انت اللي طلبت التغيير، تجاهل الرسالة وغير كلمة السر بتاعتك.', 'If this was not you, ignore this email and change your password.'],
  },
  reauthentication: {
    subject: '{{ .Token }} كود التأكيد من موجود فين؟', title: 'نتأكد إنه انت', en: 'Confirm it is you',
    text: 'بتغير حاجة مهمة في حسابك. اكتب الكود ده عشان نكمل.', enText: 'You are changing something important in your account. Enter this code to continue.', code: true,
    ignore: ['لو مش انت اللي بتعمل التغيير ده، غير كلمة السر بتاعتك دلوقتي.', 'If this was not you, change your password now.'],
  },
  'reset-password': {
    subject: 'غير كلمة السر بتاعتك في موجود فين؟', title: 'اختار كلمة سر جديدة', en: 'Choose a new password',
    text: 'وصلنا طلب نغير كلمة السر بتاعة حسابك. دوس على الزرار واكتب كلمة السر الجديدة.', enText: 'We got a request to change your password. Tap the button and enter a new one.', button: ['غير كلمة السر', 'Change password'],
    ignore: ['لو مش انت اللي طلبت، تجاهل الرسالة. كلمة السر القديمة هتفضل شغالة.', 'If you did not ask for this, ignore this email. Your current password keeps working.'],
  },
};

const english = (text, style = '') => `<p dir="ltr" lang="en" style="margin:0;color:${muted};font-size:14px;line-height:1.6;${style}">${text}</p>`;
// Eight digits have to fit a 320 px phone. They stay one run of text, so they can be copied and phones offer to fill them in.
const code = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:26px 0 0"><tr><td align="center" style="padding:26px 8px 22px;background:#f6f6fb;border:1px solid ${line};border-radius:16px">
        <div dir="ltr" style="color:${ink};font:700 34px/1.2 'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;letter-spacing:5px;padding-left:5px;white-space:nowrap">{{ .Token }}</div>
        <p style="margin:14px 0 0;color:${muted};font-size:13px;line-height:1.6">الكود بيشتغل مرة واحدة بس<br><span dir="ltr" lang="en">It works once</span></p>
      </td></tr></table>`;
// For whoever opens the email on the same device, and for the app, which still asks for six digits.
// The website's own link proves itself, so it works in whichever browser the phone opens it. Supabase's works only in the one that asked,
// and stays for everything else: the app has its own address. {{ .RedirectTo }} is what the asker sent as the place to return to.
const opens = (type, style) => `{{ if eq .RedirectTo "${site}/account/callback" }}<a href="${site}/account/callback?token_hash={{ .TokenHash }}&amp;type=${type}" style="${style}">{{ else }}<a href="{{ .ConfirmationURL }}" style="${style}">{{ end }}`;
const link = ({ link: [ar, en], linkFor, anywhere }) => `${linkFor ? `{{ if ${linkFor} }}` : ''}<p style="margin:18px 0 0;font-size:14px;line-height:1.7">${anywhere ? opens('email', `color:${indigo};font-weight:700`) : `<a href="{{ .ConfirmationURL }}" style="color:${indigo};font-weight:700">`}${ar}<br><span dir="ltr" lang="en" style="font-size:13px;font-weight:400">${en}</span></a></p>${linkFor ? '{{ end }}' : ''}`;
const button = ([ar, en]) => `<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:28px auto 0"><tr><td align="center" style="border-radius:14px;background:${indigo}">
        ${opens('recovery', 'display:inline-block;padding:13px 46px;color:#ffffff;font-size:17px;font-weight:700;text-decoration:none;line-height:1.35;border-radius:14px')}${ar}<br><span dir="ltr" lang="en" style="font-size:13px;font-weight:400">${en}</span></a>
      </td></tr></table>`;

const html = (m) => `<!doctype html>
<html lang="ar" dir="rtl">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${m.title}</title></head>
<body style="margin:0;padding:0;background:${page};font-family:${font};-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${m.text} ${m.enText}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${page}"><tr><td align="center" style="padding:32px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:22px;overflow:hidden">
    <tr><td bgcolor="${night}" background="${site}/mail/turbo.jpg" height="190" valign="top" style="height:190px;padding:26px 28px;background:${night} url('${site}/mail/turbo.jpg') left center/cover no-repeat;border-radius:22px 22px 0 0">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td width="44" height="44" bgcolor="#6d28d9" style="border-radius:11px"><img src="${site}/mail/logo.png" width="44" height="44" alt="" style="display:block;border:0;border-radius:11px"></td>
        <td style="padding-right:12px;color:#ffffff;font-size:18px;font-weight:700;line-height:1.35">موجود فين؟<br><span dir="ltr" lang="en" style="color:#c3c8d8;font-size:13px;font-weight:400">Mawgood Fen</span></td>
      </tr></table>
    </td></tr>
    <tr><td align="center" style="padding:34px 28px 30px">
      <h1 style="margin:0;color:${ink};font-size:27px;line-height:1.4;font-weight:700">${m.title}</h1>
      ${english(m.en, 'font-size:15px')}
      <p style="margin:16px auto 0;max-width:400px;color:${ink};font-size:16px;line-height:1.75">${m.text}</p>
      ${english(m.enText, 'max-width:400px;margin:4px auto 0')}
      ${m.code ? code : button(m.button)}${m.link ? link(m) : ''}
    </td></tr>
    <tr><td align="right" style="padding:22px 28px 26px;border-top:1px solid ${line}">
      ${m.code ? `<p style="margin:0 0 4px;color:${ink};font-size:14px;line-height:1.7;font-weight:700">الكود ده ليك لوحدك. فريق موجود فين؟ عمره ما هيطلبه منك.</p>
      ${english('This code is only for you. Our team will never ask for it.', 'text-align:right;font-size:13px;margin-bottom:12px')}` : ''}
      <p style="margin:0;color:${muted};font-size:14px;line-height:1.7">${m.ignore[0]}</p>
      ${english(m.ignore[1], 'text-align:right;font-size:13px')}
    </td></tr>
  </table>
  <p style="margin:20px 0 0;color:#6b7083;font-size:12.5px;line-height:1.9">موجود فين؟ لقطع غيار العربيات، القاهرة، مصر<br>
    <a href="${site}/home" style="color:#4a4f63">الموقع</a> &nbsp;&nbsp; <a href="${site}/settings/help" style="color:#4a4f63">المساعدة</a> &nbsp;&nbsp; <a href="${site}/privacy" style="color:#4a4f63">الخصوصية</a></p>
</td></tr></table>
</body></html>
`;

mkdirSync(resolve(root, 'emails'), { recursive: true });
mkdirSync(resolve(root, 'public/mail'), { recursive: true });
for (const [name, m] of Object.entries(emails)) writeFileSync(resolve(root, `emails/${name}.html`), html(m));
writeFileSync(resolve(root, 'emails/subjects.json'), `${JSON.stringify(Object.fromEntries(Object.entries(emails).map(([name, m]) => [name, m.subject])), null, 2)}\n`);

// Email programs do not all read WebP, so the photograph is a JPEG. It fades into the colour that stands in for it while pictures are off.
const width = 1120, height = 380;
const fade = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs><linearGradient id="a"><stop offset=".3" stop-color="${night}" stop-opacity="0"/><stop offset=".6" stop-color="${night}"/></linearGradient><linearGradient id="b" x2="0" y2="1"><stop stop-color="${night}" stop-opacity=".94"/><stop offset=".3" stop-color="${night}" stop-opacity=".8"/><stop offset=".62" stop-color="${night}" stop-opacity="0"/></linearGradient></defs><path fill="url(#a)" d="M0 0h${width}v${height}H0z"/><path fill="url(#b)" d="M0 0h${width}v${height}H0z"/></svg>`);
const turbo = await sharp(resolve(root, 'public/branding/launch-turbo.webp')).extract({ left: 214, top: 690, width: 810, height: 440 }).resize({ width: 700, height }).toBuffer();
await sharp({ create: { width, height, channels: 3, background: night } }).composite([{ input: turbo, left: 0, top: 0 }, { input: fade }]).jpeg({ quality: 78, mozjpeg: true }).toFile(resolve(root, 'public/mail/turbo.jpg'));
await sharp(resolve(root, 'public/branding/app-icon-1024.png')).resize(132).png({ palette: true }).toFile(resolve(root, 'public/mail/logo.png'));

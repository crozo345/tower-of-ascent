# Tower of Ascent — 100% Free 24/7 Online Deployment Guide
## Option 1: Vercel (Frontend CDN) + ClawCloud Run (24/7 Docker WebSocket & Persistent SQLite)

هذا الدليل يشرح خطوة بخطوة نشر لعبتنا **مجانًا بالكامل وبدون بطاقة بنكية** مع:
- واجهة ثلاثية الأبعاد فائقة السرعة على **Vercel** (رابط HTTPS مجاني عالمي).
- سيرفر أونلاين يعمل **24/7 بدون نوم** مع **WebSocket (`wss://`)** وقرص تخزين دائم `/data` لحفظ عملات اللاعبين وأدواتهم وأسمائهم الفريدة ولوحة الصدارة للأبد على **ClawCloud Run**.

---

## الخطوة 1: رفع المشروع على GitHub (لبناء صورة Docker تلقائيًا مجانًا)
1. أنشئ مستودعًا (Repository) جديدًا على حسابك في GitHub (مثلًا `tower-of-ascent` — يُفضَّل أن يكون **Public** لتسهيل سحب صورة Docker من ClawCloud Run بدون توكن).
2. شغّل هذه الأوامر داخل مجلد المشروع:
   ```bash
   git init
   git add .
   git commit -m "Deploy Tower of Ascent v2.0 online"
   git branch -M main
   git remote add origin https://github.com/<YOUR_GITHUB_USERNAME>/tower-of-ascent.git
   git push -u origin main
   ```
3. خلال دقيقتين، سيعمل ملف GitHub Action [publish-server-image.yml](.github/workflows/publish-server-image.yml) تلقائيًا ويبني صورة السيرفر:
   ```text
   ghcr.io/<your_github_username>/tower-of-ascent-server:latest
   ```
   *(مهم: من صفحة حسابك في GitHub → تبويب **Packages** → اختر `tower-of-ascent-server` → **Package settings** → اجعلها **Public** حتى يتمكن ClawCloud Run من سحبها مباشرة).*

---

## الخطوة 2: تشغيل سيرفر الأونلاين 24/7 على ClawCloud Run (مجانًا بـ $5 رصيد شهري)
1. افتح [https://run.claw.cloud](https://run.claw.cloud) وسجّل الدخول بحسابك في **GitHub** (ستحصل تلقائيًا على رصيد **$5 مجاني متجدد شهريًا** بدون بطاقة).
2. اختر المنطقة الأقرب للاعبيك: **Frankfurt (أوروبا)** أو **Singapore**.
3. افتح **App Launchpad** → اضغط **Create App** واضبط الإعدادات التالية بدقة (تكلف أقل من ~$3.5/شهر فتبقى داخل الرصيد المجاني تمامًا 24/7!):
   - **App Name:** `tower-of-ascent-server`
   - **Image Name:** `ghcr.io/<your_github_username>/tower-of-ascent-server:latest`
   - **CPU:** `0.5 Core`
   - **Memory:** `512 Mi` (أو `1 Gi`)
   - **Replicas:** `1` *(مهم: اجعلها 1 لأن SQLite والغرفة في نفس النسخة)*
   - **Network:**
     - **Container Port:** `8787`
     - **Enable Public Access (Internet):** **ON** (`HTTP` — يدعم WebSocket `wss://` تلقائيًا!)
   - **Advanced Configuration → Environment Variables:**
     - `PORT` = `8787`
     - `TOWER_DATA` = `/data`
     - `TOWER_BOTS` = `1` *(اجعلها `0` لاحقًا إذا أردت إخفاء البوتات عندما يكثر اللاعبون الحقيقيون)*
     - `CORS_ORIGIN` = `*` *(وبعد نشر Vercel يمكنك تقييدها برابط موقعك `https://your-game.vercel.app`)*
   - **Advanced Configuration → Local Storage (Persistent Volume):**
     - **Mount Path:** `/data`
     - **Capacity:** `1 Gi`
4. اضغط **Deploy Application**.
5. بعد ثوانٍ سيظهر لك رابط عام مثل:
   ```text
   https://xxxx.eu-central-1.clawcloudrun.com
   ```
   افتح الرابط في المتصفح وتأكد أنه يعرض:
   `{"ok":true,"service":"tower-of-ascent-online","wsPath":"/world","healthPath":"/api/health"}`

---

## الخطوة 3: نشر واجهة اللعبة على Vercel وربطها بالسيرفر
1. افتح [https://vercel.com](https://vercel.com) وسجّل الدخول بحسابك في **GitHub**.
2. اضغط **Add New → Project** واختر مستودع `tower-of-ascent`.
3. سيتعرف Vercel تلقائيًا على Vite وإعدادات [vercel.json](vercel.json).
4. قبل الضغط على Deploy، افتح قسم **Environment Variables** وأضف المتغيرين التاليين (باستبدال رابط سيرفر ClawCloud الخاص بك):
   - `VITE_LEADERBOARD_API_URL` = `https://xxxx.eu-central-1.clawcloudrun.com`
   - `VITE_WORLD_URL` = `wss://xxxx.eu-central-1.clawcloudrun.com/world`
5. اضغط **Deploy**!
6. خلال دقيقة ستحصل على رابط لعبتك الدائم مثل `https://tower-of-ascent.vercel.app` — يعمل مباشرة على الكمبيوتر والهواتف بملء الشاشة وبالأونلاين مع أصدقائك من أي مكان في العالم!

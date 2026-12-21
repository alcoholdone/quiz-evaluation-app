# สมุดฝึกคำศัพท์ ป.1 (v2)

เว็บแอปฝึกคำศัพท์ภาษาอังกฤษสำหรับนักเรียน ป.1 ออกแบบเป็น **Kraft & Ink Workbook** (Option A) รองรับติดตั้งเป็น **PWA ใช้งานออฟไลน์บน iPad**, หลายโปรไฟล์ในครอบครัว, และซิงค์ข้ามเครื่องผ่าน Firebase

## Tech Stack (v2)

- **Build & UI:** Vite 7, React 19 (+ React Compiler), TypeScript (strict), Tailwind CSS v4, TanStack Router
- **State & Validation:** Zustand, Zod 4 (validate content & schemas ตอน build), `import.meta.glob` lazy chunks
- **Offline & Cloud:** `vite-plugin-pwa` (Workbox prompt-to-reload), Firebase JS SDK v12 (dynamic import + Firestore `persistentLocalCache` + optional App Check)
- **Quality & Media:** Biome 2 (format/lint + architecture boundary rules), Vitest, SVGO 4, Chart.js 4 (lazy chunk), Web Speech API, self-hosted `@fontsource/fredoka` + `@fontsource/ibm-plex-sans-thai`

## โครงสร้างโปรเจกต์

```text
content/
  units/unit-01-school/     # unit.json, words.json, dictation.json, images/*.svg
    (optional)              # special.json, grammar.json, sentences.json, review.json
  scenarios/                # prepositions.json + images/*.svg
  exams/                    # midterm-t1.json, final-t1.json, unit5-t2.json (declarative blueprints)
src/
  app/                      # App, Zustand store, PWA updater
  content/                  # Zod schemas + lazy glob registry
  engine/                   # Pure TS core (no React/DOM/Firebase): rng, plugins, blueprint, scoring
  features/                 # shelf, learn, game, dictation, special, rewards, dashboard, vocab, profiles
  routes/                   # TanStack file-based routes
  services/                 # speech, storage, migrator, charts, firebase/
  shared/                   # Workbook UI primitives & hooks
scripts/                    # validate-content.ts, check-bundle-budget.ts, extract-legacy-content.ts
tests/unit/                 # Vitest (content parity, engine, migrator, store, security config)
legacy/                     # แอปเวอร์ชันเดิม (เก็บไว้อ้างอิงจนกว่าจะ cutover)
```

## คำสั่งที่ใช้บ่อย

```bash
npm run dev               # รันในเครื่อง (Vite dev server)
npm run validate:content  # ตรวจ schema บทเรียน, SVG, dictation และ exam blueprints
npm run lint              # ตรวจ Biome format/lint + architecture boundaries
npm run typecheck         # สร้าง routeTree และตรวจ TypeScript
npm test                  # รัน Vitest unit tests
npm run build             # validate + route gen + typecheck + production build
npm run check:budget      # ตรวจขนาด bundle, lazy chunks และไฟล์ PWA
```

## การเพิ่มบทเรียน / Grammar / ประโยคตามหนังสือ

1. **เพิ่ม Unit ใหม่:** สร้างโฟลเดอร์ `content/units/unit-XX-name/` ที่มี `unit.json`, `words.json`, และ `images/*.svg` — ระบบค้นพบอัตโนมัติ ไม่ต้องแก้โค้ด
2. **เติม Grammar / ประโยค / บททบทวนตามหนังสือ (optional):** เพิ่มไฟล์ `grammar.json`, `sentences.json`, หรือ `review.json` ในโฟลเดอร์บทนั้น พร้อมฟิลด์ `bookRef` เพื่ออ้างอิงหน้าในหนังสือ
3. **เพิ่มชุดสอบ:** เพิ่มไฟล์ blueprint JSON ใน `content/exams/` แล้วรัน `npm run validate:content`

## Deploy ขึ้น Firebase Hosting (ฟรี — Spark Plan)

1. ติดตั้ง Firebase CLI (`npm i -g firebase-tools`) แล้วล็อกอิน `firebase login`
2. Build โปรเจกต์: `npm run build && npm run check:budget`
3. Deploy Preview เพื่อทดสอบก่อน:
   ```bash
   firebase hosting:channel:deploy v2-preview
   ```
4. Deploy Rules & Production:
   ```bash
   firebase deploy --only firestore:rules,hosting
   ```
5. ใน Firebase Console → Firestore สร้างเอกสาร `/allowlist/<email>` สำหรับอีเมลผู้ปกครองเพิ่มเติม (ไม่ต้องแก้ rules)
6. *(แนะนำ)* เปิด Firebase App Check และกำหนด `VITE_RECAPTCHA_SITE_KEY` ตอน build

## การย้ายข้อมูลจาก v1 → v2

- ข้อมูลเก่า `aura_kids_*` ใน `localStorage` จะถูก **สำรองไว้** ที่ `quiz_v2_legacy_backup_v1` และย้ายเข้าโปรไฟล์ `default` อัตโนมัติแบบ idempotent (ไม่ลบคีย์เดิม)
- สามารถดาวน์โหลดไฟล์สำรองข้อมูล (JSON) ได้ตลอดเวลาจากหน้า **โปรไฟล์ (`/profiles`)**

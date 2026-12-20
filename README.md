# Bilik Çarxı

Sinif üçün interaktiv bilik oyunu: müəllim 3D çarxı fırladır, çarx sual və ya iştirakçı seçir, şagirdlər cavab verir, xallar canlı xal cədvəlində görünür, oyunun sonunda mükafatlandırma mərasimi keçirilir.

Tətbiq tamamilə brauzerdə işləyir:

- server, qeydiyyat, analitika və izləmə yoxdur;
- bütün məlumatlar (suallar, şəkillər, siniflər, oyunlar) yalnız həmin brauzerin IndexedDB yaddaşında saxlanılır;
- şriftlər, səslər və bütün fayllar tətbiqin içindədir, xarici xidmətə müraciət edilmir;
- ilk yükləmədən sonra internet olmadan da işləyir (PWA).

## Tələblər

- Node.js 20 və ya daha yeni
- npm

## Quraşdırma və işə salma

```bash
npm install
npm run dev        # http://localhost:5173 ünvanında inkişaf rejimi
npm run build      # dist/ qovluğunda statik versiya
npm run preview    # hazır versiyanı yoxlamaq üçün
```

## Testlər

```bash
npm test               # Vitest: oyun mühərriki, xallandırma, ədalətli seçim, idxal təhlükəsizliyi
npm run typecheck      # TypeScript yoxlaması
npm run build && npm run test:e2e   # Playwright: tam oyun axını, iki ekran, oflayn rejim
```

Playwright ilk dəfə işlədilirsə, brauzeri quraşdırın: `npx playwright install chromium`.

## Yerləşdirmə (deploy)

`npm run build` əmri `dist/` qovluğunda tam statik sayt yaradır. Bu qovluğu istənilən statik hostinqə yükləyin: GitHub Pages, Netlify, Cloudflare Pages, məktəb serveri və ya sadə bir veb-server.

- Bütün yollar nisbidir (`base: './'`), ona görə də sayt alt qovluqda da işləyir.
- Marşrutlaşdırma `#/...` ilə edilir, serverdə əlavə yönləndirmə tənzimləməsi lazım deyil.
- Oflayn rejim (service worker) yalnız `https://` və ya `localhost` üzərində işləyir.

### GitHub Pages

Layihədə hazır iş axını var: `.github/workflows/deploy.yml`. `main` budağına hər push edildikdə testlər işə düşür, sayt yığılır və GitHub Pages-də yerləşdirilir.

1. Repozitoriyada **Settings → Pages → Build and deployment → Source** bölməsində **GitHub Actions** seçin (bir dəfə).
2. `main` budağına push edin və ya **Actions** bölməsindən iş axınını əl ilə işə salın.
3. Sayt `https://<istifadəçi>.github.io/<repozitoriya>/` ünvanında açılacaq.

## Əsas imkanlar

- **3D çarx** (Three.js): qızıl haşiyə, işıqlar, fırlanma zamanı titrəyən göstərici, tıqqıltı səsləri. WebGL olmayan cihazlarda avtomatik 2D çarx.
- **Ədalətli seçim**: nəticə animasiyadan əvvəl `crypto.getRandomValues` ilə seçilir və yaddaşda saxlanılır. Səhifə yenilənsə belə, nəticə dəyişmir.
- **7 oyun rejimi**: klassik, təsadüfi seçim, komanda, kateqoriya, çətinlik, sürətli oyun, sürət yarışı.
- **8 sual növü**, o cümlədən şəkilli suallar, KaTeX ilə riyazi düsturlar və cavab açarı olmayan suallar (müəllim qiymətləndirir).
- **Sual bankı**: kolleksiyalar, axtarış, filtrlər, toplu əməliyyatlar, JSON və Excel idxalı/ixracı, Excel şablonu.
- **İki ekran rejimi**: proyektor üçün ayrıca pəncərə. Bu pəncərə cavab açarlarını və növbəti sualları heç vaxt almır.
- **Nəticələr**: podium, xüsusi mükafatlar, sertifikatlar (PNG və çap), Excel və CSV ixracı, ətraflı statistika.
- **Ehtiyat nüsxə**: bütün məlumatlar bir JSON faylına yazılır; bərpa zamanı birləşdirmə və ya əvəzetmə seçilə bilər.

## Klaviatura qısayolları (oyun ekranında)

| Düymə | Əməliyyat |
| --- | --- |
| Boşluq | Çarxı fırlat / növbəti iştirakçı |
| Enter | Cavabı təsdiq et / davam et |
| 1–8 | Cavab variantını seç |
| → | Növbəti iştirakçı |
| P | Taymeri dayandır və ya davam etdir |
| F | Tam ekran |
| M | Səsi bağla və ya aç |
| Ctrl+Z | Son əməliyyatı geri qaytar |
| ? | Qısayollar pəncərəsi |

## Təhlükəsizlik

- İdxal edilən fayllar növ və ölçüyə görə yoxlanılır, məzmun təmizlənir. Yalnız PNG, JPEG, WebP və GIF şəkilləri qəbul olunur.
- Mətnlər HTML kimi deyil, mətn kimi göstərilir; riyazi ifadələr KaTeX ilə `trust: false` rejimində çəkilir. `eval()` istifadə edilmir.
- Excel və CSV ixracında düsturla başlayan xanalar (`=`, `+`, `-`, `@`) zərərsizləşdirilir.

## Layihə strukturu

```
src/
  engine/     oyun mühərriki: vəziyyət maşını, xallandırma, qiymətləndirmə, statistika
  wheel/      3D və 2D çarx, fırlanma fizikası
  game/       oyun ekranının hissələri (səhnə, taymer, xal cədvəli, idarəetmə)
  pages/      səhifələr
  db/         IndexedDB (Dexie), nümayiş məlumatları
  io/         idxal/ixrac, ehtiyat nüsxə, sertifikatlar
  sync/       iki ekran rejimi üçün BroadcastChannel
  i18n/az.ts  bütün interfeys mətnləri (Azərbaycan dili)
```

Bütün interfeys mətnləri `src/i18n/az.ts` faylında toplanıb.

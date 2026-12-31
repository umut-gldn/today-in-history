# 📅 Tarihte Bugün

> Günün tarihinde yaşanan önemli olayları, doğumları ve vefatları gösteren modern web uygulaması.

## 🚀 [Canlı Demo'yu Görüntüle](https://today-in-history-five.vercel.app/)

![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)

## ✨ Özellikler

- 📅 Duvar takvimi tasarımı, telefona uyumlu
- ⏪ Gün gün gezme ve istenen tarihe gitme (`?tarih=1998-05-19`)
- 🎉 Yuvarlak yıl dönümleri (10, 25, 50, 100 yıl)
- 📌 Önemli günlerde sabit öne çıkan olay (`app.js` içinde `HIGHLIGHTS`)
- 🖼️ Kayıt detayında fotoğraf, özet ve Vikipedi bağlantıları
- 🔎 Türe göre süzme (olay, doğum, ölüm)
- 🌓 Gece görünümü
- 💾 Son açılan 7 günü saklayan cache
- ⚡ Sıfır bağımlılık - Vanilla JavaScript

## 🚀 Hızlı Başlangıç

```bash
# Repoyu klonla
git clone https://github.com/umut-gldn/today-in-history.git

# Proje klasörüne gir
cd today-in-history

# index.html dosyasını tarayıcıda aç
open index.html
```

## 📁 Proje Yapısı

```
today-in-history/
├── index.html      # Ana HTML dosyası
├── style.css       # Tüm stiller (gündüz/gece)
├── app.js          # JavaScript uygulama mantığı
├── fonts/          # Yazı tipleri ve lisansları
├── vercel.json     # Vercel deployment config
├── .gitignore      # Git ignore kuralları
└── Readme.md       # Dokümantasyon
```

## 🛠️ Teknolojiler

- **HTML5** - Semantik yapı
- **CSS3** - Grid, CSS Variables, animasyon
- **JavaScript ES6+** - Fetch API, LocalStorage, History API, async/await

## 📖 Veri Kaynakları

| Kaynak | Ne zaman | Cache |
| --- | --- | --- |
| [Vikipedi](https://tr.wikipedia.org/api/rest_v1/) `feed/onthisday/all/{ay}/{gün}` | Her gün için ana kaynak | 12 saat |
| [Zumbo](https://api.zumbo.net/tarihtebugun/) | Vikipedi yanıt vermezse, yalnızca bugün için | 10 dakika |

## 📄 Lisans

MIT License - Detaylar için [LICENSE](LICENSE) dosyasına bakın.

## 🙏 Teşekkürler

- [Vikipedi](https://tr.wikipedia.org/) - Veri sağlayıcı (CC BY-SA)
- [Zumbo API](https://api.zumbo.net/) - Yedek veri sağlayıcı
- [Alfa Slab One](https://fonts.google.com/specimen/Alfa+Slab+One) ve [Archivo](https://fonts.google.com/specimen/Archivo) - Yazı tipleri (OFL)

---

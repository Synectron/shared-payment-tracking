# Play Store graphic assets checklist

Upload in Play Console → Main store listing.

| Asset | Spec | Status / source |
|-------|------|-----------------|
| App icon | 512×512 PNG, 32-bit, no alpha required for Play high-res | Use `public/icons/icon-512.png` (improve if too sparse) |
| Feature graphic | 1024×500 PNG/JPEG | Export from `play/assets/feature-graphic.svg` |
| Phone screenshots | ≥2 images, 16:9 or 9:16, min short side 320px | Capture from Android emulator / Chrome device mode on settora.opuskiln.com |
| 7" tablet (optional) | Same rules | Optional |
| TV / Wear | Not used | Skip |

## Suggested screenshot set (phone)

1. Groups home — list of groups + create form
2. Monthly tab / spends — shared ledger with balances
3. Add spend — “Who paid?” selector
4. People / settle — payback claim flow

Tip: use a clean demo group with sample data; hide personal emails.

## Feature graphic export

Open `feature-graphic.svg` in Figma, Inkscape, or Chrome and export PNG 1024×500:

```bash
# If you have Inkscape:
inkscape play/assets/feature-graphic.svg --export-filename=play/assets/feature-graphic.png -w 1024 -h 500
```

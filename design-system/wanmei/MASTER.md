# Design System Master File — 万媒

> Soft UI Evolution + 工具类 teal/slate（按 ui-ux-pro-max 检索后，避开紫系默认，落地为专业多媒体工具配色）。

**Project:** 万媒 (Wanmei)  
**Style:** Soft UI Evolution  
**Fonts:** Outfit (display) / Work Sans (body)

## Color Palette

| Role | Hex | CSS Variable |
|------|-----|--------------|
| Primary | `#0F766E` | `--color-primary` |
| On Primary | `#FFFFFF` | `--color-on-primary` |
| Secondary | `#334155` | `--color-secondary` |
| Accent | `#059669` | `--color-accent` |
| Background | `#F1F5F9` | `--color-background` |
| Foreground | `#0F172A` | `--color-foreground` |
| Card | `#FFFFFF` | `--color-card` |
| Muted | `#E2E8F0` | `--color-muted` |
| Border | `#CBD5E1` | `--color-border` |
| Sidebar | `#0F172A` | `--color-sidebar` |

## Layout

- Desktop shell: 240px dark sidebar + content panel
- Soft cards with subtle shadow, 12–16px radius
- Progress feedback on all long-running FFmpeg tasks
- No emoji icons; brand mark is geometric gradient tile

## Checklist

- [x] cursor-pointer on buttons
- [x] hover transitions ~200ms
- [x] focus-visible rings
- [x] prefers-reduced-motion respected
- [x] form labels associated with controls

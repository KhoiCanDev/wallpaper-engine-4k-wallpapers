# Steam Workshop Listing Metadata

Canonical source for the Steam Workshop item title and description ([Workshop Item #3481003621](https://steamcommunity.com/sharedfiles/filedetails/?id=3481003621)).

> **Maintenance note:** Keep this file and the plain-text `title` / `description` fields in `project.json` updated whenever user-facing features, modes, or settings change. Close the Wallpaper Engine editor (**File > Quit**) before editing `project.json` on disk.

---

## Workshop Title (`<= 128` characters)

```text
4K Daily Wallpapers — Quotes, Synced Lyrics, History & Visualizer
```

---

## Steam Workshop Description (BBCode)

Paste this block directly into the **Edit Title & Description** form on the Steam Workshop web page (`<= 8,000` UTF-8 bytes):

```bbcode
Dynamic 4K daily wallpapers from Bing Daily and Windows Spotlight with a customizable central overlay, 12 FPS-throttled audio visualizer styles, digital clock, live weather or rotation countdown, and drag-and-drop desktop layout. Built to run offline from first boot with bundled fonts and catalogs.

[h1]Main Content Modes[/h1]
Choose what appears in the central overlay (or hide it completely):
[list]
[*][b]Quotes:[/b] 400+ curated short quotes bundled offline and revealed with a typewriter animation.
[*][b]About This Wallpaper:[/b] Displays the active photo's title, location, and photographer credit, enriched with a concise Wikipedia backstory when online (falls back cleanly to title and credit offline).
[*][b]On This Day in History:[/b] Historical events for today's calendar date from Wikipedia's daily feed, backed by a bundled 366-day offline catalog (including Feb 29).
[*][b]Synced Lyrics (LRCLIB):[/b] Live synced lyrics via Wallpaper Engine Media Integration with 6 animation styles ([i]Karaoke Sweep[/i], [i]Word Pop[/i], [i]Spotlight Glow[/i], [i]Word Fade-In[/i], [i]Typewriter Reveal[/i], [i]Clean Line Highlight[/i]) and on-screen [b]−[/b] / [b]+[/b] sync offset controls on hover.
[*][b]None (Hidden):[/b] Hides the central card for an unobstructed wallpaper view.
[/list]

[h1]4K Wallpaper Rotation[/h1]
[list]
[*][b]Dual Sources:[/b] Switch between [b]Bing Daily (4K Landscape)[/b] and [b]Windows Spotlight (4K)[/b].
[*][b]Smooth Crossfades & Offline Cache:[/b] Preloads 4K images in the background before fading, caches the last loaded wallpaper for offline startups, and ships a bundled fallback image.
[*][b]Flexible Rotation:[/b] Automatic 10, 20, or 30-minute intervals plus an on-desktop [b]🎲[/b] button to shuffle on demand (automatically hidden in screensaver mode).
[/list]

[h1]12 Audio Visualizer Styles[/h1]
[list]
[*][b]Centered & Ambient:[/b] Centered Orb, Radial Bars, Beat Ripples, Bass Glow, Ambient Edge Vignette, and Audio Bokeh Particles.
[*][b]Bottom-Anchored & Character:[/b] Bottom Bars, Segmented LED Bars, Symmetric Bars, Mirrored Wave, Spectrum Line, and a musicality-aware procedural [b]Stickman Dancer[/b] (adapts across chill, lyrical, and upbeat rhythms).
[*][b]Controls & Performance:[/b] Scheme, custom, or random colors; adjustable sensitivity, opacity, size, glow contrast, and auto/manual taskbar offset. Respects your Wallpaper Engine FPS limit and drops to zero canvas redraws when audio is silent.
[/list]

[h1]Clock, Weather & Desktop Layout[/h1]
[list]
[*][b]Clock & Secondary Widget:[/b] Digital clock paired with an optional rotation [b]Countdown Timer[/b] or live [b]Weather Info[/b] (Open-Meteo with automatic IP city detection or manual [i]Lat,Lon[/i] coordinates).
[*][b]Drag-and-Drop Positioning:[/b] Drag the clock, main content card, or secondary widget anywhere on your desktop, with settings to lock or reset positions.
[*][b]Typography & Styling:[/b] 10 locally bundled monospace fonts (Share Tech Mono, Fira Code, JetBrains Mono, Roboto Mono, Source Code Pro, Inconsolata, IBM Plex Mono, Courier Prime, VT323, Space Mono) and a choice between a translucent panel overlay or minimalist text shadow.
[/list]
```

---

## Plain-Text Description (`project.json` Mirror)

Mirrors `description` in `project.json` for Wallpaper Engine's in-app **Share Wallpaper on Workshop** dialog (`<= 8,000` UTF-8 bytes):

```text
4K daily wallpapers from Bing Daily & Windows Spotlight with quotes, photo backstories, On This Day history, synced lyrics, digital clock, weather or countdown timer, and a 12-mode audio visualizer.

Features:
• 4K Wallpapers: Bing Daily & Windows Spotlight with smooth crossfade transitions, 10/20/30 min rotation, desktop shuffle button & offline caching
• 5 Main Content Modes: Curated Quotes (400+ offline), About This Wallpaper (title, credit & Wikipedia backstory), On This Day in History (live feed + 366-day offline catalog), Synced Lyrics via LRCLIB (6 karaoke/word effects + on-screen timing offset), or Hidden
• 12 Audio Visualizer Styles: Centered Orb, Radial Bars, Beat Ripples, Bottom Bars, Segmented LED Bars, Symmetric Bars, Mirrored Wave, Spectrum Line, Bass Glow, Ambient Edge Vignette, Audio Bokeh Particles & procedural Stickman Dancer
• Clock & Secondary Widget: Digital clock plus live Open-Meteo weather (auto IP city or Lat,Lon) or rotation countdown timer
• Drag-and-Drop & Custom Styling: Repositionable desktop elements (with Lock & Reset), 10 bundled monospace fonts, translucent panel or minimalist text-shadow look, custom colors & taskbar spacing
```

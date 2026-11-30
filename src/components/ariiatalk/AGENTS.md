# AriiaTalk screen
- AriiaTalk screen is src/pages/AriiaTalk.tsx (orchestration and URL state only) + src/components/ariiatalk/* + src/hooks/useAriiaTalk.ts + src/lib/ariiatalk/*; server calls go through talk() in src/lib/ariiatalk/api.ts — keeps the page small and error handling uniform.
- AriiaTalk live updates use one Realtime channel on ariiatalk_conversas (INSERT/UPDATE) only while the screen is open, falling back to a 20 s visible-tab poll when the browser has no database session — low database usage.

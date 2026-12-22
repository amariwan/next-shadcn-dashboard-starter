:root {
  color-scheme: light dark;
}

body {
  margin: 0;
  font-family:
    ui-sans-serif,
    system-ui,
    -apple-system,
    'Segoe UI',
    sans-serif;
}

.text-muted-foreground {
  color: color-mix(in oklab, currentColor 60%, transparent);
}

.rounded-lg {
  border-radius: 0.5rem;
}

.border {
  border: 1px solid color-mix(in oklab, currentColor 15%, transparent);
}

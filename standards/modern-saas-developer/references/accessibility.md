# Accessible, adaptive interfaces

Target WCAG 2.2 AA where applicable. Use the existing accessible primitives before custom widgets; automated checks help but cannot prove compliance.

- Use semantic elements, meaningful heading hierarchy, landmarks, labels and accessible names. Use native button/link/input controls where appropriate; do not emulate controls with generic clickable divs. Expose state (expanded, selected, invalid, busy) correctly.
- Support keyboard navigation with logical tab order, visible focus, no traps except intentional modal containment, Escape where expected, focus restoration and meaningful error focus. Use proper dialog/menu/tab patterns from trusted components.
- Ensure contrast (including disabled/error/focus states where applicable), do not convey information only through color, provide alt text for informative images and empty alternatives for decorative images. Respect user reduced-motion preferences.
- Test zoom/reflow, mobile touch targets, responsive layouts, long localized strings, dark/light themes, loading/empty/error states, and assistive tech where practical. Avoid overflow, cut-off controls, layout shift and unexpected focus changes.
- Associate validation errors with fields; provide clear instructions, accessible status announcements for dynamic updates where needed and consistent recovery actions. Preserve typed data after failures.
- Run available axe/Playwright accessibility checks and manual keyboard tests on changed workflows. Document limitations rather than claim full compliance from a scan.

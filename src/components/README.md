# components

Reusable, presentational React components. No game logic — data and callbacks
arrive via props.

| Component   | File             | Purpose                                                        |
| ----------- | ---------------- | -------------------------------------------------------------- |
| `Button`    | `button.tsx`     | Primary / secondary / ghost buttons, 44px targets              |
| `TextInput` | `text-input.tsx` | Labelled input matching the dark lobby theme                   |
| `CardTile`  | `card-tile.tsx`  | One card face (or back), coloured by category; optional button |
| `Countdown` | `countdown.tsx`  | Seconds until a deadline; renders nothing during SSR           |

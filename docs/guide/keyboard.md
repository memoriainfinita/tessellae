# Keyboard

[Back to the guide](README.md)

Everything in the layout works from the keyboard.

## Getting around

- **F6** and **Shift+F6** go to the next and previous group, strip or floating window, anywhere in the layout.
- **Tab** moves through the controls inside a group.
- **Shift+F10** or the menu key opens the menu of the focused tab, separator or strip.
- **Escape** closes a menu, a peeking edge or a sheet, and the focus goes back to where it was.

## Default shortcuts

These work when the focus is on the layout's own controls (tabs, separators, strips, window frames), never while typing inside a panel. The app may change them.

| Action | Windows and Linux | Mac |
|---|---|---|
| Move panel… | Alt+Shift+M | Ctrl+Shift+M |
| Pin or unpin | Alt+Shift+P | Ctrl+Shift+P |
| Float | Alt+Shift+F | Ctrl+Shift+F |
| Dock to edge | Alt+Shift+B | Ctrl+Shift+B |
| Maximize group | Alt+Shift+Enter | Ctrl+Shift+Enter |
| Undo layout change | Alt+Shift+Z | Ctrl+Shift+Z |
| Redo layout change | Alt+Shift+Y | Ctrl+Shift+Y |
| Go to tab 1 to 9 | Alt+Shift+1 to 9 | Ctrl+Shift+1 to 9 |
| Next and previous tab | Alt+Shift+Page Down and Page Up | Ctrl+Shift+Page Down and Page Up |

Without a modifier:

- on a tab, Delete closes or hides it and F2 renames it;
- on a separator, arrows move it, Enter collapses it, Home and End go to the limits;
- on a floating window's handle, arrows move it and Shift with the arrows resizes it.

Menus show each item's shortcut, written for your keyboard layout.

On a Mac laptop, where the F keys need Fn, Ctrl+F6 and Ctrl+Shift+F6 also go between groups.

In Firefox on Windows and Linux, Alt+Shift also triggers the page's access keys: if the app uses them, a shortcut may clash. Change it in the editor.

## Changing shortcuts

Open «Keyboard shortcuts…» from the Layout menu or from Preferences. Find a command, choose «Change» and press the new keys. You can add a second key, remove a shortcut, or reset one or all.

![The keyboard shortcuts list](img/shortcuts.png)

- If the keys are already in use, the editor says which command uses them and lets you take them for this one.
- Keys the browser or a screen reader keep for themselves are marked as reserved.
- Escape cancels and Tab leaves the key capture; neither can be assigned.

[Try it in the demo](https://memoriainfinita.github.io/tessellae/#keyboard)

# Board and grid

[Back to the guide](README.md)

Some apps arrange panels as a board or a grid instead of rows and columns.

## Board

A board places widgets on columns, like a dashboard. Each widget has a handle, a name and a menu, without tabs.

![A board: widgets with a handle, a name and a menu, laid on columns](../tessellae-board.png)

- Drag a widget by its handle or its title to move it; the others make room. Drag its corner to resize it.
- From the keyboard, press the handle: arrow keys move the widget one cell, Shift with the arrows changes its size, Escape puts it back. Each step is announced.
- Its menu moves it one step at a time, changes its size, and has «Remove from board» and «Open panel on the board…».
- On a narrow screen the widgets stack one under the other.

## Grid

A grid puts groups in rows and columns that share their lines. Turn a row of groups into one with «Arrange as grid» in the separator menu or the group menu.

- Each line between columns or rows is a separator: drag it, or use the arrow keys. Where two lines cross, drag the crossing to move both.
- The group menu has a «Grid» section: number of columns, equal sizes, move the group up, down or to either side, and «Change grid to splits» to go back.
- A column or row can collapse into a strip, like any separator.
- When rows don't fit, the grid scrolls up and down; it never scrolls sideways.

[Try it in the demo](https://memoriainfinita.github.io/tessellae/#board)

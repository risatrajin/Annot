# The screens

Photographed from this build, on the suite's own prototype, with nothing
connected. 0.2.0 is reports first: the panel's primary action is **Make the
PDF**, and Settings has no Connection tab.

The same pages are up at <https://annot-screens.vercel.app>. The site
itself is `preview/`. Regenerate the pictures with
`node scripts/shoot-screens.mjs`.

## Hover

The bar sits on the bottom edge. Browse and Annotate are the switch. The
section under the pointer is outlined, and the tag names the element and says
a click writes a note.

![The heading under the cursor, outlined, with the bar along the bottom](../preview/screens/01-hover.jpg)

## Composer

A click opens a card beside the thing it is about. One field: the first line
is the title, the rest is the description. Labels are a menu off the toolbar.
**Add to list** files it.

![The composer beside the heading, with Copy picked and the note written](../preview/screens/02-composer.jpg)

## The list

The panel stands beside the page and the page reflows into what is left. Each
row is the note's label, its number, the device, the day, and the title. The
markers on the page carry the same numbers. Nothing has left the browser: the
line under the list says so, and the button is **Make the PDF**.

![Two annotations in the panel, and their markers on the page](../preview/screens/03-panel.jpg)

## A note

Pressing a marker opens the note. Who wrote it, on what size of screen, and
when, then the number and the label, the title, the description, and the crop
of the element. Remove, edit, and copy the reference sit with **Retake**.

![Note 1 open beside the heading it was written on](../preview/screens/04-note.jpg)

## Every screen

The phone on the bar opens the device wall. Fourteen real sizes, each in its
own frame, and a click inside one writes the note against that device.

![The device wall, with the prototype in each frame](../preview/screens/05-devices.jpg)

## Read it back

**Read it back** lays the review down one sheet: the address, then every
annotation with its number, its label, what was said, and the picture.

![The review as one sheet, both annotations and their crops](../preview/screens/06-review.jpg)

## The report

**Make the PDF** opens that same sheet as a document. The cover names the
prototype, how many annotations, who wrote them, and when. **Save as PDF**
prints it. **Save as HTML** writes one file.

![The report: cover, then both annotations with their pictures](../preview/screens/07-report.jpg)

## Settings

Who is reviewing, then the tabs: Writing help, Annotations, On a note,
Appearance, and Remove Data. Writing help is off until the reviewer brings a
key. Connection is not in this build.

![Settings, on the Writing help tab, with the switch off](../preview/screens/08-settings.jpg)

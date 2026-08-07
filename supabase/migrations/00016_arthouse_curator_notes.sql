-- Curator notes for the six Arthouse originals curated by the editorial team.

update films
set curator_note = 'A grand, grief-stricken epic in which Nolan reaches past spectacle toward something stranger and more personal — a film about how love, physics, and memory bend each other out of shape. For all its scale, its truest images are of a parent holding on across impossible distances.'
where lower(title) = 'interstellar'
  and curator_note is null;

update films
set curator_note = 'A sun-drenched holiday home video in which every frame carries the weight of a memory not yet finished hurting. Charlotte Wells leaves the story open to interpretation and lets the quiet devastate you — a debut that knows grief is a language you only learn by failing to say it aloud.'
where lower(title) = 'aftersun'
  and curator_note is null;

update films
set curator_note = 'Two men, one rock, and a lighthouse that punishes them for asking what it is. Eggers builds a folk-horror fable out of Robert Pattinson and Willem Dafoe''s magnificent performances, shot in claustrophobic black and white that turns madness into something you can practically smell.'
where lower(title) = 'the lighthouse'
  and curator_note is null;

update films
set curator_note = 'A class-war thriller that fires on every cylinder at once — part heist, part family drama, part stairway to nowhere. Bong Joon Ho orchestrates tone like a conductor mid-blackout, making you laugh at the exact moment the floor drops out from under you.'
where lower(title) = 'parasite'
  and curator_note is null;

update films
set curator_note = 'Shot in black and white on the streets of a Paris under seige by its own future, La Haine is a Molotov of a film — 24 hours in the life of three friends, told with restless handheld energy that still feels dangerous decades later. Kassovitz captures the fury of a generation that ran out of patience.'
where lower(title) = 'la haine'
  and curator_note is null;

update films
set curator_note = 'A breathless crash-course in poverty, friendship, and the velocity of a single bad decision. Meirelles and Lund photograph the favela of Rio with documentary urgency, turning a coming-of-age story into a bullet wound on screen. City of God never lets you forget that the kids with the cameras grew up faster than the ones with guns.'
where lower(title) = 'city of god'
  and curator_note is null;

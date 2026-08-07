-- Landing page config for the onboarding (landing) page
CREATE TABLE IF NOT EXISTS landing_config (
  id INTEGER PRIMARY KEY,
  featured_film_id INTEGER REFERENCES films(id) ON DELETE SET NULL,
  tagline TEXT,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE landing_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Landing config public read" ON landing_config;
DROP POLICY IF EXISTS "Landing config admin all" ON landing_config;

CREATE POLICY "Landing config public read" ON landing_config
  FOR SELECT USING (TRUE);

CREATE POLICY "Landing config admin all" ON landing_config
  FOR ALL USING (is_admin());

INSERT INTO landing_config (id, featured_film_id, tagline)
SELECT 1, id,
       'A home for the films nobody else is showing — curated daily by people who love cinema.'
FROM films
WHERE title = 'Spider-Man: Into the Spider-Verse'
LIMIT 1
ON CONFLICT (id) DO UPDATE SET featured_film_id = EXCLUDED.featured_film_id, tagline = EXCLUDED.tagline;

-- Seed The First Draft articles from the original hardcoded editorial content
INSERT INTO articles (title, subtitle, type, author, body, hero_image, featured, issue, read_time, related_film_id, published, published_at) VALUES
(
  'The Weight of Silence: How African Cinema Found Its Voice Without Losing Its Quiet',
  'On the tradition of restraint, ellipsis, and the unsaid in contemporary African filmmaking',
  'Essay', 'Amara Diallo',
  '[
    "There is a scene in David Tosh Gitonga''s Nairobi Half Life that lasts exactly eleven seconds. A young man stands at the edge of a road, watching a matatu disappear into the haze of the city. Nothing is said. No music swells. The camera does not move. And yet in those eleven seconds, an entire interior world collapses.",
    "This is the grammar of African cinema at its finest — not the grammar of explanation, but of implication. Of trust. A filmmaker trusting their audience to feel what cannot be spoken.",
    "The history of African cinema is often told as a history of struggle — against colonialism, against misrepresentation, against the indifference of international distributors. All of that is true. But it is also a history of a particular formal intelligence: the understanding that silence, in a world that has tried to silence you, becomes a radical act.",
    "When Ousmane Sembène made Borom Sarret in 1963, he did not dramatise the poverty of his protagonist. He simply watched him. The camera observed with the patience of someone who has nowhere else to be — because, crucially, neither does the subject. This observational mode — what scholars have called the \"slow pan\" of African realism — is not poverty of means. It is abundance of attention.",
    "Fast forward sixty years, and you find the same logic operating in the work of Gitonga, in Rungano Nyoni''s I Am Not a Witch, in the quiet devastation of Concerning Violence. What connects these films is not geography or language but a shared understanding: that the most important things are the things that happen between the words.",
    "This is what Arthouse exists to honour. Not cinema as product, but cinema as encounter. And encounters, unlike products, require time."
  ]'::jsonb,
  '/assets/images/hero/Nairobi Half Life.webp', TRUE, 9, '12 min read',
  (SELECT id FROM films WHERE title = 'Nairobi Half Life' LIMIT 1), TRUE, NOW()
),
(
  'Lynne Ramsay on the Space Between Frames',
  'The director of You Were Never Really Here on intuition, silence, and leaving room for the unknown',
  'Interview', 'Marcus Chen',
  '[
    "Lynne Ramsay does not like to explain her films. \"If I could say it in words,\" she tells me over the phone from Glasgow, her voice carrying the soft burr of the city she has never quite left, \"I wouldn''t need to make the film.\"",
    "This is the paradox at the heart of cinema: that the most powerful films are often the ones that resist summary. Ramsay''s work — from Ratcatcher to Morvern Callar to We Need to Talk About Kevin to You Were Never Really Here — has always operated in the spaces between language, in the gaps where meaning accumulates without explanation.",
    "Her latest project, a documentary about the Scottish landscape, represents a return to the observational mode that defined her early work. \"I''m interested in the way light falls on things,\" she says. \"The way a room can feel different at different times of day. The way a face can hold a story that the person sitting across from you will never tell.\"",
    "What makes Ramsay''s cinema so enduring is not plot but texture. She builds films the way a painter builds a canvas — layer by layer, each frame weighted with intention. \"The best advice I ever got,\" she says, \"was to trust the audience. Give them space. They will meet you there.\""
  ]'::jsonb,
  '/assets/images/hero/You Were Never Really Here.webp', FALSE, 9, '18 min read',
  (SELECT id FROM films WHERE title = 'You Were Never Really Here' LIMIT 1), TRUE, NOW()
),
(
  'Perfect Days: Wim Wenders Finds Grace in Routine',
  'A quiet masterpiece about finding beauty in the ordinary',
  'Review', 'Sofia Laurent',
  '[
    "Wim Wenders has always been a poet of the everyday. From the empty highways of Paris, Texas to the angel-haunted streets of Wings of Desire, his cinema finds transcendence in the mundane. Perfect Days, his latest, may be the purest expression of this vision yet.",
    "The film follows Hirayama, a Tokyo toilet cleaner whose life is a study in quiet ritual. He wakes, waters his plants, drives to work, listens to cassette tapes of Lou Reed and Patti Smith, photographs the trees, reads Faulkner before bed. Nothing extraordinary happens. And yet the film is extraordinary — a meditation on contentment that refuses to mistake drama for meaning.",
    "At 78, Wenders has made a film that feels like a summation. Not of a career, but of a way of seeing. In an era of algorithmic disruption and narrative excess, Perfect Days is a quiet reminder that the most radical thing a film can do is simply pay attention."
  ]'::jsonb,
  '/assets/images/hero/Perfect Days.webp', FALSE, 9, '8 min read',
  (SELECT id FROM films WHERE title = 'Perfect Days' LIMIT 1), TRUE, NOW()
),
(
  'The Radical Patience of Chantal Akerman',
  'Why the slowest films often say the most',
  'Filmmaker Spotlight', 'Daniel Kowalski',
  '[
    "Chantal Akerman understood something that most filmmakers never learn: that duration is not a stylistic choice but a moral one. To hold a shot is to insist that this moment matters. To cut is to say that it does not.",
    "Her masterpiece, Jeanne Dielman, 23 quai du Commerce, 1080 Bruxelles, runs over three hours. It depicts, in almost real time, the daily routine of a widowed housewife — making coffee, peeling potatoes, making the bed, receiving clients as a sex worker. The film is a radical act of attention. Every gesture becomes significant because Akerman refuses to decide which gestures are significant.",
    "When Sight & Sound named Jeanne Dielman the greatest film of all time in 2022, displacing Vertigo and Citizen Kane, the decision was met with predictable controversy. But the choice was not about canons. It was about what cinema is for. Is cinema a machine for stories, or is it a machine for presence? Akerman''s answer is unequivocal.",
    "Her work is a challenge to a culture of distraction. In an age of infinite scroll, the radical patience of Chantal Akerman is not a relic of the past. It is a map to the future."
  ]'::jsonb,
  '/assets/images/hero/Jeanne Dielman.webp', TRUE, 8, '15 min read',
  (SELECT id FROM films WHERE title = 'Jeanne Dielman, 23 quai du Commerce, 1080 Bruxelles' LIMIT 1), TRUE, NOW()
),
(
  'Dune: Part Two — The Epic Reimagined',
  'Denis Villeneuve completes his vision of Frank Herbert''s masterpiece',
  'Review', 'Elena Vasquez',
  '[
    "It is rare that a blockbuster feels both enormous and intimate. Denis Villeneuve''s Dune: Part Two achieves this impossible balance with the confidence of a filmmaker who has earned the right to think big.",
    "Where the first film was a slow-burn introduction to the world of Arrakis — its politics, its ecology, its mythology — the second is a full-throated epic of rebellion and transformation. Timothée Chalamet''s Paul Atreides completes his journey from reluctant heir to messianic figure, and Villeneuve gives the transformation the weight it deserves.",
    "What distinguishes Villeneuve''s Dune from other sci-fi epics is its commitment to scale as meaning. Every shot is composed to convey the vastness of the world and the smallness of the people within it. The film is a masterclass in what cinema can do when it treats spectacle not as an end but as a language."
  ]'::jsonb,
  '/assets/images/hero/Dune Part Two.webp', FALSE, 8, '10 min read',
  (SELECT id FROM films WHERE title = 'Dune: Part Two' LIMIT 1), TRUE, NOW()
),
(
  'The Last Great Movie Theaters',
  'A photographic journey through the surviving palaces of cinema',
  'Essay', 'Visual Essay',
  '[
    "There is a room in every city where light becomes story. The movie theater is a sacred space — a cathedral of shadows where strangers gather to share the same dream. But these spaces are disappearing.",
    "The rise of streaming has accelerated a decline that began with the multiplex. The great single-screen theaters — the palazzos of Hollywood''s golden age, the art deco landmarks of postwar Europe, the community cinemas of Africa and Asia — are closing at an alarming rate.",
    "This essay is a photographic elegy for the places that made cinema what it was. From the crumbling facades of Cairo''s cinemas to the restored splendour of the Paris Theatre in New York, these images capture a world that is vanishing. They are a reminder that cinema was never just about the image on screen. It was about the room where the image appeared."
  ]'::jsonb,
  '/assets/images/hero/Cinema Paradiso.webp', FALSE, 8, '7 min read',
  (SELECT id FROM films WHERE title = 'Cinema Paradiso' LIMIT 1), TRUE, NOW()
),
(
  'Steve McQueen on Grief, Art, and Small Axe',
  'The filmmaker on his career-defining series of films',
  'Interview', 'Amara Diallo',
  '[
    "Steve McQueen''s Small Axe is not a series. It is a song cycle. Five films, each a standalone story about London''s West Indian community, together forming something larger than the sum of their parts. \"I wanted to make films about joy,\" McQueen says. \"Not just suffering. Joy.\"",
    "The project began with a question: why are there so few films about the everyday lives of Black Britons? \"We have films about slavery, about civil rights, about struggle,\" McQueen explains. \"But where are the films about people just living? About falling in love, about going to work, about dancing?\"",
    "Small Axe answers that question with an emphatic affirmation of life. From the reggae-soaked dancehalls of Lovers Rock to the courtroom drama of Mangrove, these films pulse with the energy of people who refuse to be defined by their oppression.",
    "The title comes from a Jamaican proverb: If you are the big tree, we are the small axe. It means that no matter how powerful the system, a determined few can bring it down. But it also means something gentler: that small acts of joy are themselves acts of resistance."
  ]'::jsonb,
  '/assets/images/hero/Small Axe.webp', FALSE, 7, '20 min read',
  (SELECT id FROM films WHERE title = 'Small Axe' LIMIT 1), TRUE, NOW()
),
(
  'The Director Who Forgot to Make a Bad Film',
  'How Bong Joon-ho defies every rule of modern filmmaking',
  'Essay', 'Marcus Chen',
  '[
    "Bong Joon-ho has never made a bad film. This is not hyperbole. From his 2000 debut Barking Dogs Never Bite to the Oscar-sweeping Parasite, the South Korean director has maintained a level of consistency that borders on the supernatural.",
    "What makes Bong unique is not just his technical mastery — though his command of tone, pace, and visual storytelling is extraordinary — but his refusal to be categorised. His films are comedies that become tragedies, thrillers that become satires, genre exercises that transcend genre entirely.",
    "Consider Parasite. The film shifts so seamlessly between tones that critics exhausted their thesaurus trying to describe it. Dark comedy, social thriller, family drama, horror — it is all of these and none of them. Bong has said he wanted to make a film about class that felt like a rollercoaster. He succeeded beyond anyone''s expectations.",
    "\"The most important thing,\" Bong has said, \"is to never look down on your audience. They will feel it if you do.\" It is a lesson that too many filmmakers forget. Bong never has."
  ]'::jsonb,
  '/assets/images/hero/Parasite.webp', TRUE, 7, '14 min read',
  (SELECT id FROM films WHERE title = 'Parasite' LIMIT 1), TRUE, NOW()
),
(
  'Past Lives: A Film About the Words We Never Say',
  'Celine Song''s debut is a meditation on love, fate, and the paths not taken',
  'Review', 'Sofia Laurent',
  '[
    "In-yun. The Korean concept of providence — the idea that every encounter between two people is the result of thousands of previous encounters across countless lifetimes. It is the word at the heart of Celine Song''s extraordinary debut, Past Lives.",
    "The film opens with a simple premise: a woman, her American husband, and the Korean childhood sweetheart she left behind twenty years earlier spend an evening together in New York. That is almost all that happens. And yet the film is a masterpiece of emotional precision — a study of what it means to wonder about the life you did not live.",
    "Song, a Korean-Canadian playwright making her directorial debut, brings a theatrical sensitivity to the material. Every scene is composed with the care of someone who understands that the most dramatic moments are often the quietest. The camera lingers. The silences are allowed to breathe.",
    "Past Lives is not a film about love triangles. It is a film about the architecture of longing — the way we build entire inner lives around the people we almost became. It is one of the most assured debuts in recent memory."
  ]'::jsonb,
  '/assets/images/hero/Past Lives.webp', FALSE, 7, '9 min read',
  (SELECT id FROM films WHERE title = 'Past Lives' LIMIT 1), TRUE, NOW()
),
(
  'The Death of the Algorithm',
  'Why the future of streaming belongs to human curation',
  'Essay', 'Arthouse Editorial',
  '[
    "Streaming platforms were supposed to liberate cinema. Instead, they buried it under an endless feed of content designed to keep eyes on screens, not hearts in stories.",
    "The algorithm was supposed to know us better than we know ourselves. Instead, it reduced us to data points — our viewing habits, our completion rates, our genre preferences. It learned what we would tolerate but never what we might love. It optimised for satisfaction but eliminated surprise.",
    "This is the central failure of algorithmic curation: it reinforces taste rather than expanding it. The algorithm shows you more of what you already like, trapping you in a spiral of diminishing returns. You watch a Korean thriller, and suddenly your feed is full of Asian action films. You watch a documentary, and your recommendations become a lecture series. The algorithm cannot distinguish between curiosity and identity.",
    "Human curation is the antidote. A human being can say: \"You liked Parasite. Here is something completely different that you might also love — not because it is similar, but because it is excellent.\" A human being can take risks. Can introduce you to a filmmaker you have never heard of, from a country you have never visited, telling a story you did not know you needed.",
    "This is why Arthouse exists. Not to replace the algorithm, but to offer an alternative. A space where cinema is curated by people who love it — who understand that the best films are not the ones that confirm what you already know, but the ones that change how you see."
  ]'::jsonb,
  '/assets/images/hero/Taxidermia.webp', FALSE, 9, '11 min read',
  NULL, TRUE, NOW()
);

// Brainrot Academy: static, hand-written content. No AI anywhere.

export const SUBJECTS = {
  biology:   { name: 'Biology',          icon: '🧬', color: '#7CFF4F', boss: 'The Biology Beast',        bossLine: 'I am made of 37 trillion cells and ALL of them hate you.' },
  history:   { name: 'History',          icon: '🏛️', color: '#FFC93C', boss: 'The History Goblin',       bossLine: 'Those who forget history get attacked by me.' },
  languages: { name: 'Languages',        icon: '🗣️', color: '#FF5FA2', boss: 'The Vocabulary Vampire',   bossLine: 'I drink words. Yours look delicious.' },
  math:      { name: 'Mathematics',      icon: '📐', color: '#4FC3FF', boss: 'The Mathematics Demon',    bossLine: 'Your chances of winning approach zero.' },
  chemistry: { name: 'Chemistry',        icon: '⚗️', color: '#B47CFF', boss: 'The Chemistry Chimera',    bossLine: 'Prepare to be dissolved.' },
  physics:   { name: 'Physics',          icon: '⚛️', color: '#5CE1E6', boss: 'The Physics Phantom',      bossLine: 'An object in defeat stays in defeat.' },
  geography: { name: 'Geography',        icon: '🌍', color: '#3DDC97', boss: 'The Geography Golem',      bossLine: 'You are lost. Literally.' },
  economics: { name: 'Economics',        icon: '📈', color: '#FF8A3D', boss: 'The Economics Ogre',       bossLine: 'Your knowledge is in a recession.' },
  cs:        { name: 'Computer Science', icon: '💻', color: '#8C9EFF', boss: 'The Code Kraken',          bossLine: 'Segmentation fault: your brain.' },
  other:     { name: 'Other',            icon: '✨', color: '#C6FF3D', boss: 'The Gremlin of Everything', bossLine: 'I know a little about everything. You know less.' },
};

export const DECK_ICONS = ['🧠','🧬','🏛️','🗣️','📐','⚗️','⚛️','🌍','📈','💻','📚','🎯','🔥','💀','🐸','🦴','🪐','🎨','🎵','⚖️','🩺','💸','🧪','✨'];
export const DECK_COLORS = ['#9B5CFF','#7CFF4F','#3DA9FF','#FFC93C','#FF5FA2','#FF8A3D','#5CE1E6','#C6FF3D'];

// ── Brainrot feedback library ─────────────────────────────────────
export const FEEDBACK = {
  normal: {
    correct: ['Nice one.', 'Correct!', 'Locked in.', 'That’s the one.', 'Clean recall.', 'Nailed it.', 'Yep, exactly.', 'Memory: working.', 'Smooth.', 'You know this.'],
    wrong:   ['Not quite. It’ll come back soon.', 'Close enough to learn from.', 'No worries, we’ll replay this one.', 'Now you’ve seen it. That counts.', 'Mistakes are how memory gets built.', 'This one’s on the comeback list.'],
  },
  slightly: {
    correct: ['Your neurons are absolutely cooking.', 'Bro actually remembered.', 'Massive brain activity detected.', 'The council approves.', 'You are becoming dangerously intelligent.', 'Neuron goes brrr.', 'Big brain energy confirmed.', 'Certified smart moment.', 'The hippocampus said yes.', 'Lowkey genius behaviour.'],
    wrong:   ['The neuron has left the chat.', 'Your brain deleted the file.', 'That knowledge was not installed.', 'The mitochondria is disappointed.', 'We will reinstall this information.', 'Brain buffering… please wait.', 'Skill issue (temporary).', 'Plot twist: you’ll know it next time.'],
  },
  absolutely: {
    correct: ['NEURONS AT 400% CAPACITY.', 'Bro is speedrunning the syllabus.', 'Sigma recall. Unmatched.', 'The council has convened and they are SCREAMING.', 'Your brain just hit the griddy.', 'Academic aura +1000.', 'The professor fears you now.', 'Synapses doing backflips rn.', 'This is your villain origin story (as a genius).', 'Galaxy brain unlocked. Touch grass later.'],
    wrong:   ['Brain.exe has stopped responding.', 'The last neuron just rage quit.', '404: knowledge not found.', 'Bro’s hippocampus went on vacation.', 'Ctrl+Z on that thought.', 'Emotional damage (to the neuron).', 'The brain cell is buffering in 144p.', 'Respawning knowledge… stand by.'],
  },
};

export const BRAINROT_LEVELS = [
  { id: 'normal',     name: 'Normal',            desc: 'Calm, friendly feedback.' },
  { id: 'slightly',   name: 'Slightly cooked',   desc: 'Memes, light chaos.' },
  { id: 'absolutely', name: 'Absolutely cooked', desc: 'Maximum brainrot. Extra particles.' },
];

export const SESSION_LINES = {
  tiny:  ['That was 30 seconds of learning. Your future self appreciates it.', 'Tiny session, real progress.', 'Started is the hardest part. You did it.'],
  short: ['One minute well spent. Seriously.', 'Your brain just did a quick workout.', 'Small win secured. Those stack up.'],
  long:  ['That was a proper session. Respect.', 'Your memory just leveled up for real.', 'Big study energy. Take a break, you earned it.'],
};

// ── Cosmetics ─────────────────────────────────────────────────────
// unlock: { level: n } or { boss: 'first' | 'hard' }
export const SKINS = [
  { id: 'bubblegum', name: 'Bubblegum',  a: '#FF9EC7', b: '#FF6FAE', line: '#C2477F', unlock: { level: 1 } },
  { id: 'acid',      name: 'Acid',       a: '#D4FF6B', b: '#7CFF4F', line: '#3E9E1F', unlock: { level: 2 } },
  { id: 'ice',       name: 'Brain Freeze', a: '#B5F3FF', b: '#4FC3FF', line: '#2378A8', unlock: { level: 6 } },
  { id: 'grape',     name: 'Grape Soda', a: '#D2B0FF', b: '#9B5CFF', line: '#5E2DB0', unlock: { level: 4 } },
  { id: 'gold',      name: 'Solid Gold', a: '#FFE58A', b: '#FFB627', line: '#A86B00', unlock: { level: 10 } },
  { id: 'galaxy',    name: 'Galaxy Brain', a: '#7B6CFF', b: '#2B1A7A', line: '#140A45', unlock: { level: 15 }, stars: true },
  { id: 'rainbow',   name: 'Prism',      a: '#FF6FAE', b: '#4FC3FF', line: '#6A3FB5', unlock: { level: 18 }, rainbow: true },
  { id: 'zombie',    name: 'Zombie',     a: '#B7E07A', b: '#6E9C3A', line: '#3B5A1C', unlock: { boss: 'first' } },
];

export const ACCESSORIES = [
  { id: 'none',       name: 'None',          unlock: { level: 1 } },
  { id: 'glasses',    name: 'Study Glasses', unlock: { level: 3 } },
  { id: 'cap',        name: 'Grad Cap',      unlock: { level: 5 } },
  { id: 'headphones', name: 'Lo-fi Headphones', unlock: { level: 7 } },
  { id: 'crown',      name: 'Crown',         unlock: { level: 9 } },
  { id: 'halo',       name: 'Halo',          unlock: { level: 14 } },
  { id: 'wizard',     name: 'Wizard Hat',    unlock: { level: 17 } },
  { id: 'horns',      name: 'Boss Horns',    unlock: { boss: 'hard' } },
];

// Scene backgrounds. Files live in assets/bg/sceneNN.jpg; the tint gradient is the fallback.
export const SCENES = [
  { id: 'scene01', name: 'Fallen Helmet',     a: '#C9A77C', b: '#4A3520' },
  { id: 'scene02', name: 'Mirror Garden',     a: '#B08AA8', b: '#3A2038' },
  { id: 'scene03', name: 'The Viaduct',       a: '#9AA0AA', b: '#1E2228' },
  { id: 'scene04', name: 'Golden Library',    a: '#F2CF6A', b: '#7A5414' },
  { id: 'scene05', name: 'Secret Shrine',     a: '#7A4E8C', b: '#160A1E' },
  { id: 'scene06', name: 'Forum Under Stars', a: '#3A5AA0', b: '#060E26' },
  { id: 'scene07', name: 'The Emperor',       a: '#F08068', b: '#8A2A1E' },
  { id: 'scene08', name: 'Snowy Forum',       a: '#B9A6CC', b: '#3E3050' },
  { id: 'scene09', name: 'Arena Depths',      a: '#F2913A', b: '#4A1406' },
  { id: 'scene10', name: 'Neptune’s Harbor',  a: '#B8484E', b: '#3A0A10' },
  { id: 'scene11', name: 'Rainy Pantheon',    a: '#3C6CD8', b: '#0A1A4A' },
  { id: 'scene12', name: 'Sunset Temple',     a: '#F5B07A', b: '#8A4A1E' },
  { id: 'scene13', name: 'Misty Arch',        a: '#A4ACE6', b: '#2E3470' },
  { id: 'scene14', name: 'Marble Hall',       a: '#EDE3D2', b: '#8C7A5E' },
  { id: 'scene15', name: 'Pyramid Sunset',    a: '#FF9A2E', b: '#5A1E04' },
  { id: 'scene16', name: 'Pink Atrium',       a: '#E07AAE', b: '#5A1638' },
  { id: 'scene17', name: 'Volcano Terrace',   a: '#D02A2A', b: '#3A0404' },
  { id: 'scene18', name: 'Athena’s Peak',     a: '#C2CAD8', b: '#4A5468' },
  { id: 'scene19', name: 'Overgrown Ruins',   a: '#C8902E', b: '#3A2406' },
  { id: 'scene20', name: 'Island Temple',     a: '#E86878', b: '#6A1A2A' },
];

export const BACKGROUNDS = [
  { id: 'void', name: 'The Void', unlock: { level: 1 } },
  ...SCENES.map((sc, i) => ({ id: sc.id, name: sc.name, scene: true, unlock: { level: i < 3 ? 1 : 2 + Math.floor((i - 3) * 1.1) } })),
];

export const FRAMES = [
  { id: 'classic', name: 'Classic', unlock: { level: 1 } },
  { id: 'neon',    name: 'Neon',    unlock: { level: 2 } },
  { id: 'holo',    name: 'Holo',    unlock: { level: 8 } },
  { id: 'gold',    name: 'Gold',    unlock: { level: 11 } },
  { id: 'glitch',  name: 'Glitch',  unlock: { level: 13 } },
];

export const TITLES = [
  { id: 'apprentice', name: 'Neuron Apprentice', unlock: { level: 1 } },
  { id: 'certified',  name: 'Certified Brainrot', unlock: { level: 3 } },
  { id: 'goblin',     name: 'Memory Goblin',      unlock: { level: 5 } },
  { id: 'menace',     name: 'Academic Menace',    unlock: { level: 8 } },
  { id: 'demon',      name: 'Knowledge Demon',    unlock: { level: 12 } },
  { id: 'final',      name: 'The Final Neuron',   unlock: { level: 20 } },
  { id: 'overlord',   name: 'Neuron Overlord',    unlock: { level: 25 } },
  { id: 'omnibrain',  name: 'Omnibrain',          unlock: { level: 30 } },
  { id: 'slayer',     name: 'Boss Slayer',        unlock: { boss: 'first' } },
  { id: 'hardmode',   name: 'Hard Mode Enjoyer',  unlock: { boss: 'hard' } },
];

export const BRAIN_EXPRESSIONS = ['happy', 'excited', 'confused', 'sleeping', 'celebrating', 'neutral'];

// ── Achievements ──────────────────────────────────────────────────
export const ACHIEVEMENTS = [
  { id: 'first_card',   icon: '🃏', name: 'First Card',         desc: 'Answer your first flashcard.' },
  { id: 'brain_booted', icon: '🔌', name: 'Brain Booted',       desc: 'Complete your first study session.' },
  { id: 'tiny_win',     icon: '⏱️', name: 'Tiny Win',           desc: 'Finish a 30-second session.' },
  { id: 'deck_builder', icon: '🧱', name: 'Deck Builder',       desc: 'Create your own deck.' },
  { id: 'card_smith',   icon: '✍️', name: 'Card Smith',         desc: 'Create 10 flashcards.' },
  { id: 'goblin',       icon: '👺', name: 'Memory Goblin',      desc: 'Review 20 cards.' },
  { id: 'centurion',    icon: '💯', name: 'Centurion',          desc: 'Review 100 cards.' },
  { id: 'first_master', icon: '⭐', name: 'Locked In',          desc: 'Master your first card.' },
  { id: 'master10',     icon: '🌟', name: 'Ten Out Of Ten',     desc: 'Master 10 cards.' },
  { id: 'boss_slayer',  icon: '⚔️', name: 'Boss Slayer',        desc: 'Win your first boss battle.' },
  { id: 'hard_mode',    icon: '😈', name: 'Hard Mode Enjoyer',  desc: 'Win a boss battle on Hard.' },
  { id: 'collector',    icon: '🗃️', name: 'Knowledge Collector', desc: 'Unlock 10 collectible cards.' },
  { id: 'comeback',     icon: '🔁', name: 'Comeback Arc',       desc: 'Return after a break of 3+ days.' },
  { id: 'reinstalled',  icon: '💾', name: 'Forgotten No More',  desc: 'Successfully review 10 previously forgotten cards.' },
  { id: 'streak3',      icon: '🔥', name: 'Warming Up',         desc: 'Study on 3 days in a row.' },
  { id: 'streak7',      icon: '☄️', name: 'On A Roll',          desc: 'Study on 7 days in a row.' },
  { id: 'speedrun',     icon: '⚡', name: 'Speedrunner',        desc: 'Complete a Speed mode session.' },
  { id: 'combo10',      icon: '🎯', name: 'Combo Brain',        desc: 'Get 10 correct answers in a row.' },
  { id: 'level5',       icon: '5️⃣', name: 'Level 5',            desc: 'Reach level 5.' },
  { id: 'level10',      icon: '🔟', name: 'Double Digits',      desc: 'Reach level 10.' },
];
export const ACHIEVEMENT_XP = 20;

// ── Daily quests (picked deterministically from the date) ────────
export const QUESTS = [
  { id: 'answer5',  event: 'answer',  target: 5, name: 'Answer 5 questions',       icon: '❓' },
  { id: 'correct5', event: 'correct', target: 5, name: 'Get 5 answers right',      icon: '✅' },
  { id: 'learn3',   event: 'new',     target: 3, name: 'Learn 3 new cards',        icon: '🆕' },
  { id: 'tricky4',  event: 'tricky',  target: 4, name: 'Review 4 tricky cards',    icon: '🧩', needs: 'tricky' },
  { id: 'combo3',   event: 'combo',   target: 3, name: 'Get 3 right in a row',     icon: '🔗' },
  { id: 'session1', event: 'session', target: 1, name: 'Finish any study session', icon: '🏁' },
  { id: 'boss1',    event: 'boss',    target: 1, name: 'Complete one boss battle', icon: '👹', needs: 'boss' },
  { id: 'create2',  event: 'create',  target: 2, name: 'Create 2 new cards',       icon: '✏️' },
];
export const QUEST_XP = 50;

// ── Starter content so studying works in one tap ─────────────────
export const STARTER_DECKS = [
  {
    name: 'Brain Basics', subject: 'biology', icon: '🧬', color: '#7CFF4F', difficulty: 'easy',
    description: 'A starter deck about the squishy stuff. Edit or delete anytime.',
    cards: [
      ['What is the function of mitochondria?', 'Produces energy (ATP) for the cell', 'The power plant of the cell. Basically the electricity bill department.'],
      ['Which part of the brain is key for forming new memories?', 'The hippocampus', 'Shaped like a seahorse. Saves your files. Sometimes forgets to press Ctrl+S.'],
      ['What molecule carries genetic information?', 'DNA', 'Your body’s source code. No comments, terrible documentation.'],
      ['What do red blood cells carry around the body?', 'Oxygen', 'Delivery drivers. 5-star rating. Never tipped.'],
      ['What organ pumps blood through the body?', 'The heart', 'Has been on a nonstop shift since before you were born.'],
      ['What is the largest organ of the human body?', 'The skin', 'Technically you are wearing your biggest organ right now.'],
      ['What process do plants use to turn light into food?', 'Photosynthesis', 'Plants literally eat sunlight. Main character energy.'],
      ['What are the gaps between neurons called?', 'Synapses', 'The group chat where neurons gossip.'],
      ['How many chambers does the human heart have?', 'Four', 'A four-room apartment with very strict one-way doors.'],
      ['What does the cell nucleus contain?', 'The cell’s DNA', 'The boss’s office. Do not enter without a membrane pass.'],
      ['Which blood cells fight infections?', 'White blood cells', 'The bouncers of your bloodstream.'],
      ['What gas do humans breathe out as waste?', 'Carbon dioxide', 'Plants’ favourite snack. You’re welcome, plants.'],
    ],
  },
  {
    name: 'World Capitals Speedrun', subject: 'geography', icon: '🌍', color: '#3DA9FF', difficulty: 'medium',
    description: 'Classic capitals. Perfect for multiple choice and boss fights.',
    cards: [
      ['Capital of Japan?', 'Tokyo', 'Home of 37 million people and at least 37 million vending machines.'],
      ['Capital of Australia?', 'Canberra', 'Not Sydney. Never Sydney. Canberra knows and is sad about it.'],
      ['Capital of Canada?', 'Ottawa', 'Not Toronto. The geography boss loves this trick.'],
      ['Capital of Brazil?', 'Brasília', 'A city built from scratch in the 1950s, shaped like an airplane.'],
      ['Capital of Germany?', 'Berlin', ''],
      ['Capital of Kenya?', 'Nairobi', ''],
      ['Capital of Egypt?', 'Cairo', 'Pyramids are just down the road. Casual.'],
      ['Capital of South Korea?', 'Seoul', ''],
      ['Capital of Turkey?', 'Ankara', 'Not Istanbul. Istanbul is just the famous cousin.'],
      ['Capital of Mexico?', 'Mexico City', 'Built on a lake. Slowly sinking. Still iconic.'],
      ['Capital of Norway?', 'Oslo', ''],
      ['Capital of Argentina?', 'Buenos Aires', 'Means “good airs”. Vibes confirmed.'],
    ],
  },
];

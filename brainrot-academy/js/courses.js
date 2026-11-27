// Language courses: Duolingo-style path of themed units, Anki-style flashcards underneath.
// Words only enter the spaced-repetition system once their (tiny) lesson is taken.
import { S, save, addDeck, deckCards, getDeck, getProg, isMastered, checkAll } from './core.js';

// [word, reading, english, german, emoji, optional funny note]
const RU = [
  { id: 'greet', title: 'Greetings', emoji: '👋', words: [
    ['привет', 'privét', 'hi', 'hallo', '👋', 'Sounds like “pre-vet”. Say hi before the vet appointment.'],
    ['пока', 'poká', 'bye', 'tschüss', '🙋'],
    ['спасибо', 'spasíbo', 'thank you', 'danke', '🙏', 'Spa? See Bo? Thank you!'],
    ['пожалуйста', 'pozhálujsta', 'please / you’re welcome', 'bitte', '🥺', 'The final boss of Russian spelling. You got this.'],
    ['да', 'da', 'yes', 'ja', '✅'],
    ['нет', 'net', 'no', 'nein', '❌'],
    ['извините', 'izviníte', 'excuse me / sorry', 'Entschuldigung', '😅'],
    ['хорошо', 'khoroshó', 'good / okay', 'gut', '👍'],
  ] },
  { id: 'people', title: 'Family & Friends', emoji: '👪', words: [
    ['я', 'ya', 'I', 'ich', '🙋', 'Looks like a backwards R. It is just you.'],
    ['ты', 'ty', 'you (informal)', 'du', '👉'],
    ['мама', 'máma', 'mom', 'Mama', '👩'],
    ['папа', 'pápa', 'dad', 'Papa', '👨'],
    ['друг', 'drug', 'friend', 'Freund', '🤝', 'Your friend is not a drug. Or is he?'],
    ['брат', 'brat', 'brother', 'Bruder', '👦'],
    ['сестра', 'sestrá', 'sister', 'Schwester', '👧'],
    ['ребёнок', 'rebyónok', 'child', 'Kind', '👶'],
  ] },
  { id: 'nums', title: 'Numbers', emoji: '🔢', words: [
    ['один', 'odín', 'one', 'eins', '1️⃣'],
    ['два', 'dva', 'two', 'zwei', '2️⃣'],
    ['три', 'tri', 'three', 'drei', '3️⃣'],
    ['четыре', 'chetýre', 'four', 'vier', '4️⃣'],
    ['пять', 'pyat’', 'five', 'fünf', '5️⃣'],
    ['шесть', 'shest’', 'six', 'sechs', '6️⃣'],
    ['семь', 'sem’', 'seven', 'sieben', '7️⃣'],
    ['восемь', 'vósem’', 'eight', 'acht', '8️⃣'],
  ] },
  { id: 'food', title: 'Food & Drinks', emoji: '🍞', words: [
    ['вода', 'vodá', 'water', 'Wasser', '💧', 'Vodka literally means “little water”. Respect the water.'],
    ['хлеб', 'khleb', 'bread', 'Brot', '🍞'],
    ['чай', 'chay', 'tea', 'Tee', '🍵'],
    ['кофе', 'kófe', 'coffee', 'Kaffee', '☕'],
    ['яблоко', 'yábloko', 'apple', 'Apfel', '🍎'],
    ['молоко', 'molokó', 'milk', 'Milch', '🥛'],
    ['мясо', 'myáso', 'meat', 'Fleisch', '🥩'],
    ['суп', 'sup', 'soup', 'Suppe', '🍲', 'Sup? Soup.'],
  ] },
  { id: 'verbs', title: 'Everyday Verbs', emoji: '🏃', words: [
    ['есть', 'yest’', 'to eat', 'essen', '🍽️'],
    ['пить', 'pit’', 'to drink', 'trinken', '🥤'],
    ['идти', 'idtí', 'to go (on foot)', 'gehen', '🚶'],
    ['говорить', 'govorít’', 'to speak', 'sprechen', '🗣️'],
    ['хотеть', 'khotét’', 'to want', 'wollen', '🤤'],
    ['знать', 'znat’', 'to know', 'wissen', '🧠'],
    ['любить', 'lyubít’', 'to love', 'lieben', '❤️'],
    ['спать', 'spat’', 'to sleep', 'schlafen', '😴'],
  ] },
  { id: 'city', title: 'In the City', emoji: '🏙️', words: [
    ['дом', 'dom', 'house', 'Haus', '🏠'],
    ['школа', 'shkóla', 'school', 'Schule', '🏫'],
    ['магазин', 'magazín', 'shop', 'Laden', '🛒', 'Not a magazine. A shop. Classic false friend.'],
    ['город', 'górod', 'city', 'Stadt', '🏙️'],
    ['улица', 'úlitsa', 'street', 'Straße', '🛣️'],
    ['вокзал', 'vokzál', 'train station', 'Bahnhof', '🚉'],
    ['туалет', 'tualét', 'toilet', 'Toilette', '🚻'],
    ['больница', 'bol’nítsa', 'hospital', 'Krankenhaus', '🏥'],
  ] },
  { id: 'time', title: 'Time', emoji: '⏰', words: [
    ['сегодня', 'segódnya', 'today', 'heute', '📅'],
    ['завтра', 'závtra', 'tomorrow', 'morgen', '⏭️'],
    ['вчера', 'vcherá', 'yesterday', 'gestern', '⏮️'],
    ['сейчас', 'seychás', 'now', 'jetzt', '⏱️'],
    ['день', 'den’', 'day', 'Tag', '☀️'],
    ['ночь', 'noch’', 'night', 'Nacht', '🌙'],
    ['утро', 'útro', 'morning', 'Morgen (früh)', '🌅'],
    ['неделя', 'nedélya', 'week', 'Woche', '🗓️'],
  ] },
  { id: 'describe', title: 'Describing Things', emoji: '🎨', words: [
    ['большой', 'bol’shóy', 'big', 'groß', '🐘'],
    ['маленький', 'málen’kiy', 'small', 'klein', '🐜'],
    ['плохой', 'plokhóy', 'bad', 'schlecht', '👎'],
    ['горячий', 'goryáchiy', 'hot', 'heiß', '🔥'],
    ['холодный', 'kholódnyy', 'cold', 'kalt', '🧊'],
    ['новый', 'nóvyy', 'new', 'neu', '✨'],
    ['красивый', 'krasívyy', 'beautiful', 'schön', '🌸'],
    ['интересный', 'interésnyy', 'interesting', 'interessant', '🤔'],
  ] },
  { id: 'online', title: 'Chronically Online', emoji: '📱', words: [
    ['телефон', 'telefón', 'phone', 'Handy', '📱'],
    ['интернет', 'internét', 'internet', 'Internet', '🌐'],
    ['видео', 'vídeo', 'video', 'Video', '🎬'],
    ['музыка', 'múzyka', 'music', 'Musik', '🎵'],
    ['скучно', 'skúchno', 'boring', 'langweilig', '🥱', 'What you say after 2 seconds without TikTok.'],
    ['весело', 'vésyelo', 'fun', 'lustig', '🥳'],
    ['устал', 'ustál', 'tired (said by a guy)', 'müde (Mann)', '😮‍💨'],
    ['круто', 'krúto', 'cool', 'cool', '😎'],
  ] },
];

const ZH = [
  { id: 'greet', title: 'Greetings', emoji: '👋', words: [
    ['你好', 'nǐ hǎo', 'hello', 'hallo', '👋', 'Literally “you good”. Vibe check as a greeting.'],
    ['再见', 'zàijiàn', 'goodbye', 'tschüss', '🙋', 'Literally “again see”. See you again!'],
    ['谢谢', 'xièxie', 'thank you', 'danke', '🙏', 'Sounds like “shyeh-shyeh”. Say it twice, mean it once.'],
    ['请', 'qǐng', 'please', 'bitte', '🥺'],
    ['是', 'shì', 'yes / to be', 'ja / sein', '✅'],
    ['不', 'bù', 'no / not', 'nein / nicht', '❌'],
    ['对不起', 'duìbuqǐ', 'sorry', 'Entschuldigung', '😅'],
    ['好', 'hǎo', 'good', 'gut', '👍', 'Woman 女 + child 子 = good. Wholesome.'],
  ] },
  { id: 'people', title: 'Family & Friends', emoji: '👪', words: [
    ['我', 'wǒ', 'I / me', 'ich', '🙋'],
    ['你', 'nǐ', 'you', 'du', '👉'],
    ['妈妈', 'māma', 'mom', 'Mama', '👩', 'First tone, flat and calm. Unlike mom when you forget the tones.'],
    ['爸爸', 'bàba', 'dad', 'Papa', '👨'],
    ['朋友', 'péngyou', 'friend', 'Freund', '🤝'],
    ['哥哥', 'gēge', 'older brother', 'älterer Bruder', '👦'],
    ['姐姐', 'jiějie', 'older sister', 'ältere Schwester', '👧'],
    ['孩子', 'háizi', 'child', 'Kind', '👶'],
  ] },
  { id: 'nums', title: 'Numbers', emoji: '🔢', words: [
    ['一', 'yī', 'one', 'eins', '1️⃣', 'One line. One. Easiest character of your life.'],
    ['二', 'èr', 'two', 'zwei', '2️⃣'],
    ['三', 'sān', 'three', 'drei', '3️⃣'],
    ['四', 'sì', 'four', 'vier', '4️⃣'],
    ['五', 'wǔ', 'five', 'fünf', '5️⃣'],
    ['六', 'liù', 'six', 'sechs', '6️⃣'],
    ['七', 'qī', 'seven', 'sieben', '7️⃣'],
    ['八', 'bā', 'eight', 'acht', '8️⃣', 'The lucky number. Sounds like “prosper”.'],
  ] },
  { id: 'food', title: 'Food & Drinks', emoji: '🍜', words: [
    ['水', 'shuǐ', 'water', 'Wasser', '💧'],
    ['米饭', 'mǐfàn', 'rice (cooked)', 'Reis', '🍚'],
    ['茶', 'chá', 'tea', 'Tee', '🍵'],
    ['咖啡', 'kāfēi', 'coffee', 'Kaffee', '☕'],
    ['苹果', 'píngguǒ', 'apple', 'Apfel', '🍎', 'Yes, also the phone brand.'],
    ['牛奶', 'niúnǎi', 'milk', 'Milch', '🥛', 'Literally “cow milk”. Straight to the point.'],
    ['肉', 'ròu', 'meat', 'Fleisch', '🥩'],
    ['面条', 'miàntiáo', 'noodles', 'Nudeln', '🍜'],
  ] },
  { id: 'verbs', title: 'Everyday Verbs', emoji: '🏃', words: [
    ['吃', 'chī', 'to eat', 'essen', '🍽️', 'Has a mouth 口 in it. Makes sense.'],
    ['喝', 'hē', 'to drink', 'trinken', '🥤'],
    ['去', 'qù', 'to go', 'gehen', '🚶'],
    ['说', 'shuō', 'to speak', 'sprechen', '🗣️'],
    ['想', 'xiǎng', 'to want / to think', 'wollen / denken', '🤤'],
    ['知道', 'zhīdào', 'to know', 'wissen', '🧠'],
    ['爱', 'ài', 'to love', 'lieben', '❤️'],
    ['睡觉', 'shuìjiào', 'to sleep', 'schlafen', '😴'],
  ] },
  { id: 'city', title: 'In the City', emoji: '🏙️', words: [
    ['家', 'jiā', 'home', 'Zuhause', '🏠', 'A roof 宀 over a pig 豕. Home sweet home.'],
    ['学校', 'xuéxiào', 'school', 'Schule', '🏫'],
    ['商店', 'shāngdiàn', 'shop', 'Laden', '🛒'],
    ['城市', 'chéngshì', 'city', 'Stadt', '🏙️'],
    ['路', 'lù', 'road', 'Straße', '🛣️'],
    ['火车站', 'huǒchēzhàn', 'train station', 'Bahnhof', '🚉', 'Fire-car-station. Trains used to be fire cars.'],
    ['厕所', 'cèsuǒ', 'toilet', 'Toilette', '🚻'],
    ['医院', 'yīyuàn', 'hospital', 'Krankenhaus', '🏥'],
  ] },
  { id: 'time', title: 'Time', emoji: '⏰', words: [
    ['今天', 'jīntiān', 'today', 'heute', '📅'],
    ['明天', 'míngtiān', 'tomorrow', 'morgen', '⏭️'],
    ['昨天', 'zuótiān', 'yesterday', 'gestern', '⏮️'],
    ['现在', 'xiànzài', 'now', 'jetzt', '⏱️'],
    ['白天', 'báitiān', 'daytime', 'Tag (tagsüber)', '☀️'],
    ['晚上', 'wǎnshang', 'evening / night', 'Abend', '🌙'],
    ['早上', 'zǎoshang', 'morning', 'Morgen (früh)', '🌅'],
    ['星期', 'xīngqī', 'week', 'Woche', '🗓️'],
  ] },
  { id: 'describe', title: 'Describing Things', emoji: '🎨', words: [
    ['大', 'dà', 'big', 'groß', '🐘', 'A person 人 stretching their arms wide. Big!'],
    ['小', 'xiǎo', 'small', 'klein', '🐜'],
    ['坏', 'huài', 'bad', 'schlecht', '👎'],
    ['热', 'rè', 'hot', 'heiß', '🔥'],
    ['冷', 'lěng', 'cold', 'kalt', '🧊'],
    ['新', 'xīn', 'new', 'neu', '✨'],
    ['漂亮', 'piàoliang', 'beautiful', 'schön', '🌸'],
    ['有意思', 'yǒu yìsi', 'interesting', 'interessant', '🤔'],
  ] },
  { id: 'online', title: 'Chronically Online', emoji: '📱', words: [
    ['手机', 'shǒujī', 'phone', 'Handy', '📱', 'Hand-machine. Accurate.'],
    ['网络', 'wǎngluò', 'internet', 'Internet', '🌐'],
    ['视频', 'shìpín', 'video', 'Video', '🎬'],
    ['音乐', 'yīnyuè', 'music', 'Musik', '🎵'],
    ['无聊', 'wúliáo', 'boring', 'langweilig', '🥱'],
    ['好玩', 'hǎowán', 'fun', 'lustig', '🥳'],
    ['累', 'lèi', 'tired', 'müde', '😮‍💨'],
    ['酷', 'kù', 'cool', 'cool', '😎', 'Sounds like “cool” on purpose. Loan-word energy.'],
  ] },
];


// Knowledge facts: [question EN, question DE, answer EN, answer DE, emoji, optional fun note]
const GK = [
  { id: 'capitals', title: 'World Capitals', emoji: '🌍', words: [
    ['Capital of France?', 'Hauptstadt von Frankreich?', 'Paris', 'Paris', '🇫🇷'],
    ['Capital of Spain?', 'Hauptstadt von Spanien?', 'Madrid', 'Madrid', '🇪🇸'],
    ['Capital of Italy?', 'Hauptstadt von Italien?', 'Rome', 'Rom', '🇮🇹', 'All roads lead here. Literally the meme.'],
    ['Capital of Japan?', 'Hauptstadt von Japan?', 'Tokyo', 'Tokio', '🇯🇵'],
    ['Capital of Canada?', 'Hauptstadt von Kanada?', 'Ottawa', 'Ottawa', '🇨🇦', 'Not Toronto. Toronto is just loud about it.'],
    ['Capital of Australia?', 'Hauptstadt von Australien?', 'Canberra', 'Canberra', '🇦🇺', 'Not Sydney. Sydney is the main character, Canberra has the job.'],
    ['Capital of Brazil?', 'Hauptstadt von Brasilien?', 'Brasília', 'Brasília', '🇧🇷'],
    ['Capital of Egypt?', 'Hauptstadt von Ägypten?', 'Cairo', 'Kairo', '🇪🇬'],
  ] },
  { id: 'earth', title: 'Planet Earth', emoji: '🌋', words: [
    ['Largest ocean on Earth?', 'Größter Ozean der Erde?', 'Pacific Ocean', 'Pazifik', '🌊'],
    ['Longest river in the world (classic answer)?', 'Längster Fluss der Welt (klassische Antwort)?', 'Nile', 'Nil', '🏞️', 'The Amazon fans are typing… (it’s debated).'],
    ['Highest mountain on Earth?', 'Höchster Berg der Erde?', 'Mount Everest', 'Mount Everest', '🏔️', '8,849 m. Your Wi-Fi does not reach.'],
    ['Largest hot desert?', 'Größte heiße Wüste?', 'Sahara', 'Sahara', '🏜️'],
    ['Largest country by area?', 'Flächenmäßig größtes Land?', 'Russia', 'Russland', '🗺️'],
    ['Smallest country in the world?', 'Kleinstes Land der Welt?', 'Vatican City', 'Vatikanstadt', '⛪', 'You can walk across it faster than a TikTok loads.'],
    ['Country with the most people?', 'Land mit den meisten Einwohnern?', 'India', 'Indien', '👥'],
    ['Largest rainforest?', 'Größter Regenwald?', 'Amazon', 'Amazonas', '🌳'],
  ] },
  { id: 'space', title: 'Space', emoji: '🚀', words: [
    ['Planet closest to the Sun?', 'Planet, der der Sonne am nächsten ist?', 'Mercury', 'Merkur', '☀️'],
    ['Largest planet in our solar system?', 'Größter Planet unseres Sonnensystems?', 'Jupiter', 'Jupiter', '🪐', 'Over 1,000 Earths would fit inside. Absolute unit.'],
    ['Which planet is called the Red Planet?', 'Welcher Planet heißt der Rote Planet?', 'Mars', 'Mars', '🔴'],
    ['Planet famous for its huge rings?', 'Planet, berühmt für seine Ringe?', 'Saturn', 'Saturn', '💍'],
    ['Name of our galaxy?', 'Name unserer Galaxie?', 'Milky Way', 'Milchstraße', '🌌'],
    ['Hottest planet in our solar system?', 'Heißester Planet unseres Sonnensystems?', 'Venus', 'Venus', '🔥', 'Hotter than Mercury thanks to a toxic greenhouse. Big villain energy.'],
    ['Planet farthest from the Sun?', 'Planet, der am weitesten von der Sonne entfernt ist?', 'Neptune', 'Neptun', '🧊', 'Pluto got demoted in 2006. Still grieving.'],
    ['Star at the center of our solar system?', 'Stern im Zentrum unseres Sonnensystems?', 'The Sun', 'Die Sonne', '⭐'],
  ] },
  { id: 'body', title: 'Human Body', emoji: '🫀', words: [
    ['Largest organ of the human body?', 'Größtes Organ des Menschen?', 'Skin', 'Haut', '🧍'],
    ['Organ that pumps blood?', 'Organ, das Blut pumpt?', 'Heart', 'Herz', '❤️'],
    ['Organs that filter your blood and make urine?', 'Organe, die das Blut filtern und Urin bilden?', 'Kidneys', 'Nieren', '🫘'],
    ['Organs you breathe with?', 'Organe, mit denen du atmest?', 'Lungs', 'Lunge', '🫁'],
    ['Largest internal organ?', 'Größtes inneres Organ?', 'Liver', 'Leber', '🍷', 'Can regrow parts of itself. Literally a respawn mechanic.'],
    ['Organ that controls everything (and is reading this)?', 'Organ, das alles steuert (und das hier liest)?', 'Brain', 'Gehirn', '🧠'],
    ['Where most nutrients from food are absorbed?', 'Wo werden die meisten Nährstoffe aufgenommen?', 'Small intestine', 'Dünndarm', '🍝'],
    ['Organ that uses acid to break down food?', 'Organ, das Nahrung mit Säure zersetzt?', 'Stomach', 'Magen', '🫃'],
  ] },
  { id: 'years', title: 'History Speedrun', emoji: '🏛️', words: [
    ['Columbus reaches the Americas', 'Kolumbus erreicht Amerika', '1492', '1492', '⛵'],
    ['US Declaration of Independence', 'Amerikanische Unabhängigkeitserklärung', '1776', '1776', '🗽'],
    ['French Revolution begins', 'Beginn der Französischen Revolution', '1789', '1789', '🇫🇷', 'Storming of the Bastille. Peak “we’re not taking this anymore”.'],
    ['World War I begins', 'Beginn des Ersten Weltkriegs', '1914', '1914', '🪖'],
    ['World War II ends', 'Ende des Zweiten Weltkriegs', '1945', '1945', '🕊️'],
    ['First humans land on the Moon', 'Erste Menschen landen auf dem Mond', '1969', '1969', '🌕'],
    ['Fall of the Berlin Wall', 'Fall der Berliner Mauer', '1989', '1989', '🧱'],
    ['German reunification', 'Deutsche Wiedervereinigung', '1990', '1990', '🇩🇪', 'One year after the Wall. Easy combo: 89 → 90.'],
  ] },
  { id: 'people', title: 'Who Did That?', emoji: '🧑‍🔬', words: [
    ['Came up with the theory of relativity?', 'Entwickelte die Relativitätstheorie?', 'Albert Einstein', 'Albert Einstein', '🧪', 'E = mc². The hair was also relative.'],
    ['Painted the Mona Lisa?', 'Malte die Mona Lisa?', 'Leonardo da Vinci', 'Leonardo da Vinci', '🖼️'],
    ['Discovered penicillin?', 'Entdeckte das Penicillin?', 'Alexander Fleming', 'Alexander Fleming', '💊', 'Found it because he left a messy lab over the holidays. Messy king.'],
    ['Theory of evolution by natural selection?', 'Evolutionstheorie durch natürliche Selektion?', 'Charles Darwin', 'Charles Darwin', '🐢'],
    ['First person to walk on the Moon?', 'Erster Mensch auf dem Mond?', 'Neil Armstrong', 'Neil Armstrong', '👨‍🚀'],
    ['Wrote Romeo and Juliet?', 'Schrieb Romeo und Julia?', 'William Shakespeare', 'William Shakespeare', '🎭'],
    ['Brought the printing press with movable type to Europe?', 'Brachte den Buchdruck mit beweglichen Lettern nach Europa?', 'Johannes Gutenberg', 'Johannes Gutenberg', '📜'],
    ['Composed the Ode to Joy (9th Symphony)?', 'Komponierte die Ode an die Freude (9. Sinfonie)?', 'Ludwig van Beethoven', 'Ludwig van Beethoven', '🎼', 'He was almost completely deaf when he wrote it. Absolute legend.'],
  ] },
  { id: 'chem', title: 'Chemistry Symbols', emoji: '🧪', words: [
    ['Chemical symbol for gold?', 'Chemisches Symbol für Gold?', 'Au', 'Au', '🥇', 'From Latin “aurum”. Not “Go”. Never “Go”.'],
    ['Chemical symbol for silver?', 'Chemisches Symbol für Silber?', 'Ag', 'Ag', '🥈'],
    ['Chemical symbol for iron?', 'Chemisches Symbol für Eisen?', 'Fe', 'Fe', '⚙️'],
    ['Chemical symbol for oxygen?', 'Chemisches Symbol für Sauerstoff?', 'O', 'O', '💨'],
    ['Chemical symbol for sodium?', 'Chemisches Symbol für Natrium?', 'Na', 'Na', '🧂'],
    ['Chemical formula for water?', 'Chemische Formel von Wasser?', 'H₂O', 'H₂O', '💧'],
    ['Chemical formula for carbon dioxide?', 'Chemische Formel von Kohlendioxid?', 'CO₂', 'CO₂', '🌫️'],
    ['Chemical symbol for helium?', 'Chemisches Symbol für Helium?', 'He', 'He', '🎈', 'The squeaky voice gas.'],
  ] },
  { id: 'money', title: 'Money Around the World', emoji: '💸', words: [
    ['Currency of Japan?', 'Währung von Japan?', 'Yen', 'Yen', '🇯🇵'],
    ['Currency of the United Kingdom?', 'Währung des Vereinigten Königreichs?', 'Pound sterling', 'Pfund Sterling', '🇬🇧'],
    ['Currency of the USA?', 'Währung der USA?', 'US dollar', 'US-Dollar', '🇺🇸'],
    ['Currency of Switzerland?', 'Währung der Schweiz?', 'Swiss franc', 'Schweizer Franken', '🇨🇭'],
    ['Currency of China?', 'Währung von China?', 'Renminbi (yuan)', 'Renminbi (Yuan)', '🇨🇳'],
    ['Currency of Russia?', 'Währung von Russland?', 'Ruble', 'Rubel', '🇷🇺'],
    ['Currency of India?', 'Währung von Indien?', 'Rupee', 'Rupie', '🇮🇳'],
    ['Currency of Germany?', 'Währung von Deutschland?', 'Euro', 'Euro', '🇩🇪'],
  ] },
];

export const COURSES = {
  ru: { id: 'ru', name: 'Russian', native: 'Русский', glyph: 'Я', lang: 'ru-RU', colors: ['#3DA9FF', '#FF5470'], units: RU, tagline: 'Cyrillic in tiny bites' },
  gk: { id: 'gk', name: 'Brain Reboot', native: 'General knowledge', glyph: '🧠', lang: null, knowledge: true, colors: ['#9B5CFF', '#7CFF4F'], units: GK, tagline: 'Get back the knowledge doomscrolling stole' },
  zh: { id: 'zh', name: 'Chinese', native: '中文', glyph: '中', lang: 'zh-CN', colors: ['#FF5470', '#FFC93C'], units: ZH, tagline: 'Hanzi + pinyin, zero panic' },
};

export const UNIT_COLORS = ['#9B5CFF', '#3DA9FF', '#7CFF4F', '#FFC93C', '#FF5FA2', '#5CE1E6', '#FF8A3D', '#B47CFF', '#C6FF3D'];

// ── Path model ───────────────────────────────────────────────────
// Each unit: Lesson 1 (words 1 to 4) → Lesson 2 (words 5 to 8) → Practice → Boss
export const NODE_TYPES = ['l1', 'l2', 'p', 'b'];
export function pathNodes(cid) {
  const c = COURSES[cid]; const out = [];
  c.units.forEach((u, ui) => NODE_TYPES.forEach(t => out.push({ id: `${u.id}-${t}`, type: t, unit: u, ui, course: c })));
  return out;
}
export function courseState(cid) { return (S.courses ||= {})[cid] ||= { enrolled: false, done: {} }; }
export function enroll(cid) { const st = courseState(cid); st.enrolled = true; S.activeCourse = cid; save(); }
export const enrolledCourses = () => Object.keys(COURSES).filter(k => S.courses?.[k]?.enrolled);
export function nodeStatus(cid) {
  const st = courseState(cid), nodes = pathNodes(cid);
  let currentFound = false;
  return nodes.map(n => {
    const done = !!st.done[n.id];
    let status = done ? 'done' : 'locked';
    if (!done && !currentFound) { status = 'current'; currentFound = true; }
    return { ...n, status };
  });
}
export function markDone(cid, nodeId) { const st = courseState(cid); if (!st.done[nodeId]) { st.done[nodeId] = Date.now(); save(); checkAll(); return true; } return false; }

// ── Cards ────────────────────────────────────────────────────────
export function unitDeck(cid, unit) {
  const c = COURSES[cid];
  let d = S.decks.find(x => x.course === cid && x.unit === unit.id);
  if (!d) {
    const ui = c.units.indexOf(unit);
    d = addDeck({ name: `${c.name} · ${unit.title}`, subject: c.knowledge ? 'other' : 'languages', icon: unit.emoji, color: UNIT_COLORS[ui % UNIT_COLORS.length], description: `Unit ${ui + 1} of the ${c.name} course.` }, true);
    d.course = cid; d.unit = unit.id; save();
  }
  return d;
}
const base = () => S.user.settings.base || 'en';

/** Creates (or finds) the cards for a lesson. Returns card objects in word order. */
export function lessonCards(cid, unit, half) {
  const d = unitDeck(cid, unit);
  const words = unit.words.slice(half * 4, half * 4 + 4);
  return words.map((w, i) => {
    const key = `${cid}:${unit.id}:${half * 4 + i}`;
    let card = S.cards.find(c => c.wkey === key);
    if (!card) {
      const kn = COURSES[cid].knowledge, de = base() === 'de';
      card = { id: Math.random().toString(36).slice(2) + Date.now().toString(36), deckId: d.id, front: kn && de ? w[1] : w[0], back: de ? w[3] : w[2], hint: '', example: '', funny: w[5] || '', tags: [cid, unit.id], image: '', createdAt: Date.now(),
        wkey: key, reading: kn ? '' : w[1], lang: COURSES[cid].lang, emoji: w[4], trans: kn ? { en: { f: w[0], b: w[2] }, de: { f: w[1], b: w[3] } } : { en: w[2], de: w[3] }, course: cid, knowledge: !!kn };
      S.cards.push(card);
    }
    return card;
  });
}
export function applyBaseLanguage() {
  for (const c of S.cards) {
    if (!c.trans) continue;
    const t = c.trans[base()] || c.trans.en;
    if (typeof t === 'object') { c.front = t.f; c.back = t.b; } else c.back = t;
  }
  save();
}

/** Distractor pool for course cards: same unit first, then neighbours. */
export function coursePool(card, reverse) {
  const c = COURSES[card.course]; if (!c) return [];
  const [, unitId] = card.wkey.split(':');
  const ui = c.units.findIndex(u => u.id === unitId);
  const order = [ui, ui + 1, ui - 1, ui + 2].filter(i => i >= 0 && i < c.units.length);
  const out = [];
  for (const i of order) for (const w of c.units[i].words) out.push(reverse ? w[0] : (base() === 'de' ? w[3] : w[2]));
  return out;
}

export function courseStats(cid) {
  const cards = S.cards.filter(c => c.course === cid);
  const st = courseState(cid);
  return { learned: cards.length, mastered: cards.filter(c => isMastered(getProg(c.id))).length, nodesDone: Object.keys(st.done).length, nodesTotal: COURSES[cid].units.length * 4, total: COURSES[cid].units.length * 8 };
}

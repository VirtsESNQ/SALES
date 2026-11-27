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
  { id: 'questions', title: 'Question Words', emoji: '❓', words: [
    ['что', 'chto', 'what', 'was', '🤨'],
    ['кто', 'kto', 'who', 'wer', '🕵️'],
    ['где', 'gde', 'where', 'wo', '📍'],
    ['когда', 'kogdá', 'when', 'wann', '⏰'],
    ['почему', 'pochemú', 'why', 'warum', '🤔'],
    ['как', 'kak', 'how', 'wie', '🛠️'],
    ['сколько', 'skól’ko', 'how much / how many', 'wie viel', '🔢'],
    ['куда', 'kudá', 'where to', 'wohin', '🧭'],
  ] },
  { id: 'intro', title: 'Introduce Yourself', emoji: '🙋', dialog: [[0, 1], [2, 3], [4, 5], [6, 6]], words: [
    ['Как тебя зовут?', 'Kak tebyá zovút?', 'What’s your name?', 'Wie heißt du?', '🏷️'],
    ['Меня зовут…', 'Menyá zovút…', 'My name is…', 'Ich heiße…', '🙋'],
    ['Откуда ты?', 'Otkúda ty?', 'Where are you from?', 'Woher kommst du?', '🌍'],
    ['Я из Германии.', 'Ya iz Germánii.', 'I’m from Germany.', 'Ich komme aus Deutschland.', '🇩🇪'],
    ['Сколько тебе лет?', 'Skól’ko tebé let?', 'How old are you?', 'Wie alt bist du?', '🎂'],
    ['Мне двадцать лет.', 'Mne dvádtsat’ let.', 'I’m twenty.', 'Ich bin zwanzig.', '2️⃣'],
    ['Очень приятно!', 'Óchen’ priyátno!', 'Nice to meet you!', 'Freut mich!', '🤝'],
    ['Я студент.', 'Ya studént.', 'I’m a student.', 'Ich bin Student.', '🎓'],
  ] },
  { id: 'smalltalk', title: 'Small Talk', emoji: '💬', dialog: [[0, 1], [2, 3], [4, 5], [6, 7]], words: [
    ['Как дела?', 'Kak delá?', 'How are you?', 'Wie geht’s?', '👋'],
    ['Хорошо, спасибо.', 'Khoroshó, spasíbo.', 'Good, thanks.', 'Gut, danke.', '😊'],
    ['А у тебя?', 'A u tebyá?', 'And you?', 'Und dir?', '👉'],
    ['Нормально.', 'Normál’no.', 'Fine / okay.', 'Ganz okay.', '👌'],
    ['Что нового?', 'Chto nóvogo?', 'What’s new?', 'Was gibt’s Neues?', '🆕'],
    ['Ничего особенного.', 'Nichegó osóbennogo.', 'Nothing special.', 'Nichts Besonderes.', '🤷'],
    ['Что ты делаешь?', 'Chto ty délaesh’?', 'What are you doing?', 'Was machst du?', '👀'],
    ['Я учу русский.', 'Ya uchú rússkiy.', 'I’m learning Russian.', 'Ich lerne Russisch.', '📚', 'Say this and every Russian you meet will hype you up.'],
  ] },
  { id: 'cafe', title: 'At the Café', emoji: '☕', dialog: [[1, 2], [7, 6], [4, 7]], words: [
    ['Я хочу кофе.', 'Ya khochú kófe.', 'I want a coffee.', 'Ich möchte einen Kaffee.', '☕'],
    ['Что вы хотите?', 'Chto vy khotíte?', 'What would you like?', 'Was möchten Sie?', '🧑‍🍳'],
    ['Чай, пожалуйста.', 'Chay, pozhálujsta.', 'Tea, please.', 'Einen Tee, bitte.', '🍵'],
    ['Сколько стоит?', 'Skól’ko stóit?', 'How much is it?', 'Was kostet das?', '💸'],
    ['Сто рублей.', 'Sto rubléy.', 'A hundred rubles.', 'Hundert Rubel.', '💵'],
    ['Счёт, пожалуйста.', 'Schyot, pozhálujsta.', 'The bill, please.', 'Die Rechnung, bitte.', '🧾'],
    ['Очень вкусно!', 'Óchen’ vkúsno!', 'Very tasty!', 'Sehr lecker!', '😋'],
    ['Вот, пожалуйста.', 'Vot, pozhálujsta.', 'Here you go.', 'Bitte schön.', '🫴'],
  ] },
  { id: 'around', title: 'Getting Around', emoji: '🗺️', dialog: [[0, 3], [4, 5]], words: [
    ['Где метро?', 'Gde metró?', 'Where is the metro?', 'Wo ist die U-Bahn?', '🚇'],
    ['направо', 'naprávo', 'to the right', 'rechts', '➡️'],
    ['налево', 'nalévo', 'to the left', 'links', '⬅️'],
    ['прямо', 'pryámo', 'straight ahead', 'geradeaus', '⬆️'],
    ['Это далеко?', 'Éto dalekó?', 'Is it far?', 'Ist es weit?', '📏'],
    ['Это близко.', 'Éto blízko.', 'It’s close.', 'Es ist nah.', '👣'],
    ['Я потерялся.', 'Ya poteryálsya.', 'I’m lost.', 'Ich habe mich verlaufen.', '😵‍💫'],
    ['Помогите!', 'Pomogíte!', 'Help!', 'Hilfe!', '🆘'],
  ] },
  { id: 'plans', title: 'Making Plans', emoji: '📅', dialog: [[0, 1], [2, 3], [4, 5], [6, 7]], words: [
    ['Ты свободен завтра?', 'Ty svobóden závtra?', 'Are you free tomorrow?', 'Hast du morgen Zeit?', '📅'],
    ['Да, свободен.', 'Da, svobóden.', 'Yes, I’m free.', 'Ja, habe ich.', '✅'],
    ['Давай встретимся!', 'Davay vstrétimsya!', 'Let’s meet up!', 'Lass uns treffen!', '🤝'],
    ['Во сколько?', 'Vo skól’ko?', 'At what time?', 'Um wie viel Uhr?', '🕖'],
    ['В семь часов.', 'V sem’ chasóv.', 'At seven o’clock.', 'Um sieben Uhr.', '7️⃣'],
    ['Где встретимся?', 'Gde vstrétimsya?', 'Where shall we meet?', 'Wo treffen wir uns?', '📍'],
    ['У кафе.', 'U kafé.', 'At the café.', 'Beim Café.', '☕'],
    ['До завтра!', 'Do závtra!', 'See you tomorrow!', 'Bis morgen!', '👋'],
  ] },
  { id: 'opinions', title: 'Likes & Opinions', emoji: '👍', dialog: [[4, 5], [7, 3], [2, 6]], words: [
    ['Мне нравится…', 'Mne nrávitsya…', 'I like…', 'Ich mag…', '😍'],
    ['Мне не нравится…', 'Mne ne nrávitsya…', 'I don’t like…', 'Ich mag … nicht', '🙅'],
    ['Я думаю, что…', 'Ya dúmayu, chto…', 'I think that…', 'Ich denke, dass…', '💭'],
    ['Я согласен.', 'Ya soglásen.', 'I agree.', 'Ich stimme zu.', '🤝'],
    ['Правда?', 'Právda?', 'Really?', 'Echt?', '😳'],
    ['Конечно!', 'Konéshno!', 'Of course!', 'Natürlich!', '💯', 'Written “конечно”, said “koneshno”. Russian loves a plot twist.'],
    ['Может быть.', 'Mózhet byt’.', 'Maybe.', 'Vielleicht.', '🤷'],
    ['Это круто!', 'Éto krúto!', 'That’s cool!', 'Das ist cool!', '😎'],
  ] },
  { id: 'hobbies', title: 'Hobbies', emoji: '🎮', words: [
    ['играть в игры', 'igrát’ v ígry', 'to play games', 'Spiele spielen', '🎮'],
    ['читать', 'chitát’', 'to read', 'lesen', '📖'],
    ['смотреть фильмы', 'smotrét’ fíl’my', 'to watch movies', 'Filme schauen', '🍿'],
    ['слушать музыку', 'slúshat’ múzyku', 'to listen to music', 'Musik hören', '🎧'],
    ['спорт', 'sport', 'sports', 'Sport', '🏋️'],
    ['гулять', 'gulyát’', 'to go out / hang out', 'rausgehen / abhängen', '🚶'],
    ['готовить', 'gotóvit’', 'to cook', 'kochen', '🍳'],
    ['Что ты любишь делать?', 'Chto ty lyúbish’ délat’?', 'What do you like to do?', 'Was machst du gern?', '🤔'],
  ] },
  { id: 'feelings', title: 'Weather & Feelings', emoji: '🌦️', words: [
    ['Холодно.', 'Khólodno.', 'It’s cold.', 'Es ist kalt.', '🥶'],
    ['Жарко.', 'Zhárko.', 'It’s hot.', 'Es ist heiß.', '🥵'],
    ['Идёт дождь.', 'Idyót dozhd’.', 'It’s raining.', 'Es regnet.', '🌧️', 'Literally “rain is walking”. Russian rain has legs.'],
    ['Я рад.', 'Ya rad.', 'I’m glad.', 'Ich freue mich.', '😄'],
    ['Мне грустно.', 'Mne grústno.', 'I’m sad.', 'Ich bin traurig.', '😢'],
    ['Я голоден.', 'Ya góloden.', 'I’m hungry.', 'Ich habe Hunger.', '🍔'],
    ['Мне скучно.', 'Mne skúchno.', 'I’m bored.', 'Mir ist langweilig.', '🥱'],
    ['Всё хорошо.', 'Vsyo khoroshó.', 'Everything’s fine.', 'Alles gut.', '🙂'],
  ] },
  { id: 'texting', title: 'Texting', emoji: '📲', dialog: [[0, 1], [6, 5], [7, 7]], words: [
    ['Привет, как ты?', 'Privét, kak ty?', 'Hey, how are you?', 'Hey, wie geht’s dir?', '💬'],
    ['Норм.', 'Norm.', 'Fine. (slang)', 'Passt.', '👌'],
    ['Ок.', 'Ok.', 'OK.', 'OK.', '👍'],
    ['Спс!', 'Sps!', 'Thx!', 'Danke! (Slang)', '🙏', 'Short for спасибо. Even Russians can’t be bothered to type it.'],
    ['Пиши!', 'Pishí!', 'Text me!', 'Schreib mir!', '✍️'],
    ['Я занят.', 'Ya zányat.', 'I’m busy.', 'Ich bin beschäftigt.', '⏳'],
    ['Перезвони мне.', 'Perezvoní mne.', 'Call me back.', 'Ruf mich zurück.', '📞'],
    ['Спокойной ночи!', 'Spokóynoy nóchi!', 'Good night!', 'Gute Nacht!', '🌙'],
  ] },
  { id: 'survive', title: 'Survive Any Conversation', emoji: '🗣️', dialog: [[5, 4], [6, 0]], words: [
    ['Я не понимаю.', 'Ya ne ponimáyu.', 'I don’t understand.', 'Ich verstehe nicht.', '😵'],
    ['Повторите, пожалуйста.', 'Povtoríte, pozhálujsta.', 'Please repeat.', 'Wiederholen Sie bitte.', '🔁'],
    ['Говорите медленнее.', 'Govoríte médlennee.', 'Speak more slowly.', 'Sprechen Sie langsamer.', '🐢'],
    ['Как сказать по-русски…?', 'Kak skazát’ po-rússki…?', 'How do you say … in Russian?', 'Wie sagt man … auf Russisch?', '❓'],
    ['Я немного говорю по-русски.', 'Ya nemnógo govoryú po-rússki.', 'I speak a little Russian.', 'Ich spreche ein bisschen Russisch.', '🤏'],
    ['Ты говоришь по-английски?', 'Ty govorísh’ po-anglíyski?', 'Do you speak English?', 'Sprichst du Englisch?', '🇬🇧'],
    ['Что это значит?', 'Chto éto znáchit?', 'What does that mean?', 'Was bedeutet das?', '🧐'],
    ['Спасибо за помощь!', 'Spasíbo za pómoshch’!', 'Thanks for the help!', 'Danke für die Hilfe!', '💖'],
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
  { id: 'questions', title: 'Question Words', emoji: '❓', words: [
    ['什么', 'shénme', 'what', 'was', '🤨'],
    ['谁', 'shéi', 'who', 'wer', '🕵️'],
    ['哪里', 'nǎlǐ', 'where', 'wo', '📍'],
    ['什么时候', 'shénme shíhou', 'when', 'wann', '⏰'],
    ['为什么', 'wèishénme', 'why', 'warum', '🤔'],
    ['怎么', 'zěnme', 'how', 'wie', '🛠️'],
    ['多少', 'duōshao', 'how much / how many', 'wie viel', '🔢'],
    ['吗', 'ma', 'yes/no question particle', 'Fragepartikel (Ja/Nein)', '❔', 'Stick it at the end of any sentence and it becomes a question. Cheat code.'],
  ] },
  { id: 'intro', title: 'Introduce Yourself', emoji: '🙋', dialog: [[0, 1], [2, 3], [4, 5], [6, 6]], words: [
    ['你叫什么名字？', 'nǐ jiào shénme míngzi?', 'What’s your name?', 'Wie heißt du?', '🏷️'],
    ['我叫…', 'wǒ jiào…', 'My name is…', 'Ich heiße…', '🙋'],
    ['你是哪国人？', 'nǐ shì nǎ guó rén?', 'Where are you from?', 'Woher kommst du?', '🌍'],
    ['我是德国人。', 'wǒ shì Déguó rén.', 'I’m German.', 'Ich bin Deutsche(r).', '🇩🇪', 'Déguó = “virtue country”. Germany got a nice name.'],
    ['你多大？', 'nǐ duō dà?', 'How old are you?', 'Wie alt bist du?', '🎂'],
    ['我二十岁。', 'wǒ èrshí suì.', 'I’m twenty.', 'Ich bin zwanzig.', '2️⃣'],
    ['认识你很高兴！', 'rènshi nǐ hěn gāoxìng!', 'Nice to meet you!', 'Freut mich!', '🤝'],
    ['我是学生。', 'wǒ shì xuésheng.', 'I’m a student.', 'Ich bin Student(in).', '🎓'],
  ] },
  { id: 'smalltalk', title: 'Small Talk', emoji: '💬', dialog: [[0, 1], [2, 3], [4, 5], [6, 7]], words: [
    ['你好吗？', 'nǐ hǎo ma?', 'How are you?', 'Wie geht’s dir?', '👋'],
    ['我很好，谢谢。', 'wǒ hěn hǎo, xièxie.', 'I’m good, thanks.', 'Mir geht’s gut, danke.', '😊'],
    ['你呢？', 'nǐ ne?', 'And you?', 'Und du?', '👉'],
    ['还行。', 'hái xíng.', 'It’s okay.', 'Geht so.', '👌'],
    ['最近怎么样？', 'zuìjìn zěnmeyàng?', 'How’s it going lately?', 'Wie läuft’s so?', '📆'],
    ['挺忙的。', 'tǐng máng de.', 'Pretty busy.', 'Ziemlich viel los.', '⏳'],
    ['你在做什么？', 'nǐ zài zuò shénme?', 'What are you doing?', 'Was machst du gerade?', '👀'],
    ['我在学中文。', 'wǒ zài xué Zhōngwén.', 'I’m learning Chinese.', 'Ich lerne Chinesisch.', '📚'],
  ] },
  { id: 'cafe', title: 'At the Café', emoji: '☕', dialog: [[0, 2], [7, 6], [4, 7]], words: [
    ['你要什么？', 'nǐ yào shénme?', 'What would you like?', 'Was möchtest du?', '🧑‍🍳'],
    ['我要一杯咖啡。', 'wǒ yào yì bēi kāfēi.', 'I’d like a coffee.', 'Ich hätte gern einen Kaffee.', '☕'],
    ['一杯茶，谢谢。', 'yì bēi chá, xièxie.', 'A tea, thanks.', 'Einen Tee, danke.', '🍵'],
    ['多少钱？', 'duōshao qián?', 'How much is it?', 'Was kostet das?', '💸'],
    ['二十块。', 'èrshí kuài.', 'Twenty yuan.', 'Zwanzig Yuan.', '💵'],
    ['买单！', 'mǎidān!', 'The bill, please!', 'Die Rechnung, bitte!', '🧾'],
    ['很好吃！', 'hěn hǎochī!', 'Very tasty!', 'Sehr lecker!', '😋'],
    ['给你。', 'gěi nǐ.', 'Here you go.', 'Bitte schön.', '🫴'],
  ] },
  { id: 'around', title: 'Getting Around', emoji: '🗺️', dialog: [[0, 3], [4, 5]], words: [
    ['地铁站在哪里？', 'dìtiězhàn zài nǎlǐ?', 'Where is the subway station?', 'Wo ist die U-Bahn-Station?', '🚇'],
    ['往右走', 'wǎng yòu zǒu', 'go right', 'nach rechts gehen', '➡️'],
    ['往左走', 'wǎng zuǒ zǒu', 'go left', 'nach links gehen', '⬅️'],
    ['一直走', 'yìzhí zǒu', 'go straight ahead', 'geradeaus gehen', '⬆️'],
    ['远吗？', 'yuǎn ma?', 'Is it far?', 'Ist es weit?', '📏'],
    ['不远，很近。', 'bù yuǎn, hěn jìn.', 'Not far, it’s close.', 'Nicht weit, ganz nah.', '👣'],
    ['我迷路了。', 'wǒ mílù le.', 'I’m lost.', 'Ich habe mich verlaufen.', '😵‍💫'],
    ['救命！', 'jiùmìng!', 'Help!', 'Hilfe!', '🆘'],
  ] },
  { id: 'plans', title: 'Making Plans', emoji: '📅', dialog: [[0, 1], [2, 3], [4, 5], [6, 7]], words: [
    ['你明天有空吗？', 'nǐ míngtiān yǒu kòng ma?', 'Are you free tomorrow?', 'Hast du morgen Zeit?', '📅'],
    ['有空。', 'yǒu kòng.', 'Yes, I’m free.', 'Ja, habe ich.', '✅'],
    ['我们见面吧！', 'wǒmen jiànmiàn ba!', 'Let’s meet up!', 'Lass uns treffen!', '🤝'],
    ['几点？', 'jǐ diǎn?', 'What time?', 'Um wie viel Uhr?', '🕖'],
    ['七点。', 'qī diǎn.', 'Seven o’clock.', 'Um sieben.', '7️⃣'],
    ['在哪儿见？', 'zài nǎr jiàn?', 'Where shall we meet?', 'Wo treffen wir uns?', '📍'],
    ['在咖啡店。', 'zài kāfēidiàn.', 'At the café.', 'Im Café.', '☕'],
    ['明天见！', 'míngtiān jiàn!', 'See you tomorrow!', 'Bis morgen!', '👋'],
  ] },
  { id: 'opinions', title: 'Likes & Opinions', emoji: '👍', dialog: [[4, 5], [7, 3], [2, 6]], words: [
    ['我喜欢…', 'wǒ xǐhuan…', 'I like…', 'Ich mag…', '😍'],
    ['我不喜欢…', 'wǒ bù xǐhuan…', 'I don’t like…', 'Ich mag … nicht', '🙅'],
    ['我觉得…', 'wǒ juéde…', 'I think…', 'Ich finde…', '💭'],
    ['我同意。', 'wǒ tóngyì.', 'I agree.', 'Ich stimme zu.', '🤝'],
    ['真的吗？', 'zhēn de ma?', 'Really?', 'Echt?', '😳'],
    ['当然！', 'dāngrán!', 'Of course!', 'Natürlich!', '💯'],
    ['可能吧。', 'kěnéng ba.', 'Maybe.', 'Vielleicht.', '🤷'],
    ['太酷了！', 'tài kù le!', 'That’s so cool!', 'Voll cool!', '😎'],
  ] },
  { id: 'hobbies', title: 'Hobbies', emoji: '🎮', words: [
    ['玩游戏', 'wán yóuxì', 'to play games', 'Spiele spielen', '🎮'],
    ['看书', 'kàn shū', 'to read', 'lesen', '📖'],
    ['看电影', 'kàn diànyǐng', 'to watch movies', 'Filme schauen', '🍿'],
    ['听音乐', 'tīng yīnyuè', 'to listen to music', 'Musik hören', '🎧'],
    ['运动', 'yùndòng', 'to work out / sports', 'Sport machen', '🏋️'],
    ['逛街', 'guàngjiē', 'to stroll / go shopping', 'bummeln gehen', '🛍️'],
    ['做饭', 'zuò fàn', 'to cook', 'kochen', '🍳'],
    ['你喜欢做什么？', 'nǐ xǐhuan zuò shénme?', 'What do you like to do?', 'Was machst du gern?', '🤔'],
  ] },
  { id: 'feelings', title: 'Weather & Feelings', emoji: '🌦️', words: [
    ['很冷。', 'hěn lěng.', 'It’s cold.', 'Es ist kalt.', '🥶'],
    ['很热。', 'hěn rè.', 'It’s hot.', 'Es ist heiß.', '🥵'],
    ['下雨了。', 'xià yǔ le.', 'It’s raining.', 'Es regnet.', '🌧️', 'Literally “rain came down”. Fair.'],
    ['我很开心。', 'wǒ hěn kāixīn.', 'I’m happy.', 'Ich bin glücklich.', '😄'],
    ['我很难过。', 'wǒ hěn nánguò.', 'I’m sad.', 'Ich bin traurig.', '😢'],
    ['我饿了。', 'wǒ è le.', 'I’m hungry.', 'Ich habe Hunger.', '🍔'],
    ['我很无聊。', 'wǒ hěn wúliáo.', 'I’m bored.', 'Mir ist langweilig.', '🥱'],
    ['没事。', 'méishì.', 'It’s fine / no problem.', 'Alles gut.', '🙂'],
  ] },
  { id: 'texting', title: 'Texting', emoji: '📲', dialog: [[0, 1], [4, 2], [6, 6]], words: [
    ['在吗？', 'zài ma?', 'You there?', 'Bist du da?', '💬'],
    ['在。', 'zài.', 'I’m here.', 'Bin da.', '🙋'],
    ['好的。', 'hǎo de.', 'OK.', 'OK.', '👍'],
    ['谢啦！', 'xiè la!', 'Thx!', 'Danke! (locker)', '🙏'],
    ['给我发消息！', 'gěi wǒ fā xiāoxi!', 'Text me!', 'Schreib mir!', '✍️'],
    ['我在忙。', 'wǒ zài máng.', 'I’m busy.', 'Ich bin beschäftigt.', '⏳'],
    ['晚安！', 'wǎn’ān!', 'Good night!', 'Gute Nacht!', '🌙'],
    ['哈哈哈', 'hāhāhā', 'lol', 'haha', '😂', 'In texts people also write 666 for “nice, that’s skilled”.'],
  ] },
  { id: 'survive', title: 'Survive Any Conversation', emoji: '🗣️', dialog: [[5, 4], [6, 0]], words: [
    ['我听不懂。', 'wǒ tīng bu dǒng.', 'I don’t understand.', 'Ich verstehe nicht.', '😵'],
    ['请再说一遍。', 'qǐng zài shuō yí biàn.', 'Please say it again.', 'Bitte noch einmal.', '🔁'],
    ['请说慢一点。', 'qǐng shuō màn yìdiǎn.', 'Please speak slower.', 'Bitte langsamer.', '🐢'],
    ['用中文怎么说？', 'yòng Zhōngwén zěnme shuō?', 'How do you say it in Chinese?', 'Wie sagt man das auf Chinesisch?', '❓'],
    ['我会说一点中文。', 'wǒ huì shuō yìdiǎn Zhōngwén.', 'I speak a little Chinese.', 'Ich spreche ein bisschen Chinesisch.', '🤏'],
    ['你会说英语吗？', 'nǐ huì shuō Yīngyǔ ma?', 'Do you speak English?', 'Sprichst du Englisch?', '🇬🇧'],
    ['这是什么意思？', 'zhè shì shénme yìsi?', 'What does this mean?', 'Was bedeutet das?', '🧐'],
    ['谢谢你的帮助！', 'xièxie nǐ de bāngzhù!', 'Thanks for your help!', 'Danke für deine Hilfe!', '💖'],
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
export const nodeTypes = u => (u.dialog ? ['l1', 'l2', 'c', 'p', 'b'] : u.pack ? (u.packIndex % 5 === 4 ? ['l1', 'l2', 'p', 'b'] : ['l1', 'l2', 'p']) : ['l1', 'l2', 'p', 'b']);

// ── Level packs (B2/C1 goal): big open word lists, loaded on demand ──
export const LEVEL_EMOJI = { A1: '🌱', A2: '🌿', B1: '🌳', B2: '🔥', C1: '🧠', C2: '👑' };
export const PACK_SOURCES = { ru: 'OpenRussian.org dictionary data, CC BY-SA 4.0', zh: 'Complete HSK Vocabulary by Yanis Zafirópulos, MIT' };
const packLoading = {};
export function loadPack(cid) {
  const c = COURSES[cid];
  if (!c || !PACK_SOURCES[cid] || c.packLoaded) return Promise.resolve(false);
  return (packLoading[cid] ||= fetch(`assets/packs/${cid}.json`).then(r => r.json()).then(data => {
    const known = new Set(c.units.flatMap(u => u.words.map(w => w[0].replace(/[。？！，.?!]/g, ''))));
    const words = data.words.filter(w => !known.has(w[0]));
    const counters = {};
    for (let i = 0; i < words.length; i += 8) {
      const chunk = words.slice(i, i + 8); if (chunk.length < 4) break;
      const level = chunk[0][4]; counters[level] = (counters[level] || 0) + 1;
      const packIndex = i / 8;
      c.units.push({ id: `pk${packIndex}`, pack: true, packIndex, level, title: `${level} · Pack ${counters[level]}`, emoji: LEVEL_EMOJI[level] || '📦',
        words: chunk.map(w => [w[0], w[1], w[2], w[3] || w[2], LEVEL_EMOJI[w[4]] || '✨', '']) });
    }
    c.packLoaded = true;
    window.dispatchEvent(new Event('ba:refresh'));
    return true;
  }).catch(() => { packLoading[cid] = null; return false; }));
}
/** Mark every node before unit index `ui` as done (placement skip). Words of skipped units are not added. */
export function skipToUnit(cid, ui) {
  const st = courseState(cid);
  for (const n of pathNodes(cid)) if (n.ui < ui && !st.done[n.id]) st.done[n.id] = 'skipped';
  save();
}
export function pathNodes(cid) {
  const c = COURSES[cid]; const out = [];
  c.units.forEach((u, ui) => nodeTypes(u).forEach(t => out.push({ id: `${u.id}-${t}`, type: t, unit: u, ui, course: c })));
  return out;
}
export const CHAT_PARTNER = { ru: { name: 'Sasha', avatar: '🧑🏼‍🎤' }, zh: { name: 'Xiao Li', avatar: '👩🏻‍💻' } };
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
  const key = unit.pack ? `lvl-${unit.level}` : unit.id;
  let d = S.decks.find(x => x.course === cid && x.unit === key);
  if (!d && unit.pack) {
    d = addDeck({ name: `${c.name} · ${unit.level}`, subject: 'languages', icon: LEVEL_EMOJI[unit.level] || '📦', color: UNIT_COLORS[Object.keys(LEVEL_EMOJI).indexOf(unit.level) % UNIT_COLORS.length], description: `${unit.level} words of the ${c.name} course.` }, true);
    d.course = cid; d.unit = key; save();
  }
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
  const words = unit.words.slice(half * 4, half === 0 ? 4 : unit.words.length);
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
  return { learned: cards.length, mastered: cards.filter(c => isMastered(getProg(c.id))).length, nodesDone: Object.keys(st.done).length, nodesTotal: pathNodes(cid).length, total: COURSES[cid].units.reduce((a, u) => a + u.words.length, 0) };
}

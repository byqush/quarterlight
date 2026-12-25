// What seven of the fourteen say: Odile, Juno, Osric, Captain Lull, Ansel, Imani and Old Pell. The shape is described in index.js, the voices in shared/people.js.
// Nobody here knows where Ida is, and nobody says anything about the Hunt. What they do remember is one small thing she did for each of them.
// Ansel is the only one who puts the sun and the kettle side by side, and he leaves it at that: whoever wants to know more has to have seen the shop.

export const NORTH = {
  odile: {
    first: [
      'New arrival from the terrace. Bright, slightly scattered. Odile Wick. I keep the lamps.',
      'Visibility good. I can see somebody I have not met. Odile Wick, lamps.',
      'Mild dusk, one stranger, clearing up. I am Odile Wick. If it glows, it is my department.',
    ],
    greet: [
      'Steady light on all streets. One visitor.',
      'Calm and clear. My round starts at my own door, so the way home is always lit. Ida Arkwright worked that out. She gave no reason.',
      'Brighter spell arriving from your direction, {name}.',
      '{name}. The forecast said warm, and here you are.',
      'It has been dim without you, {name}. Several days of it. Improving now.',
    ],
    talk: [
      ['Two lamps out on the north side. A mild dark expected.', 'Can I help with that?', 'You are already standing in the light. That is half the work.'],
      ['Tonight: orange low in the west. Tomorrow: the same. I like a reliable sky.', 'Do you never miss the morning?', 'I have a photograph of one. Overexposed.'],
      ['A lamp hums before it goes. The third by the tram stop has been humming since I got up.', 'Maybe it is singing.', 'Then it is singing goodbye. I carry a spare bulb.'],
      ['Neon is weather. Bulbs are climate. People mix that up.', 'And candles?', 'Candles are gossip. Quick, warm, gone by the door.'],
      ['Reflections on wet stone count as lamps. I write them down in pencil.', 'That is cheating.', 'It is accounting. The street looks twice as rich.'],
      ['Somebody always blows one out. Always one. I have stopped being angry and started counting.', 'How many are there?', 'All of them but one. That is the exact number.'],
    ],
    friend: [
      'All lamps lit at once, for one minute. That is the whole wish. The minute I can bring. For the lamps I need all of you.',
      'I am afraid of the dark. It is a practical reason to choose this work. Nobody has guessed.',
      'I give the lamps names when nobody listens. The crooked one by the market is called Uncle.',
    ],
    close: 'I once let a lamp go out on purpose. To see who would notice. You would have. I will not need to try it again.',
    pals: {
      imani: 'Imani Vesper brings tea to other people on their feet. She has been standing longer than my tallest lamp.',
      gus: 'Gus paints a letter, I light it. We have never discussed it. It is the best conversation I have.',
    },
    grey: [
      'Collectors. Grey front, low cloud, no rain. Where they stand, a marquee goes dark.',
      'Amalgam puts a hood over a light and calls it order. I call it weather. Weather passes when people come out.',
    ],
    gift: {
      ask: 'Unexpected delivery. I am looking at your hands.',
      liked: 'That holds light. It goes on the inside pocket, next to the spare bulb. Outlook: excellent.',
      plain: 'Kind. A warm current from the south. I will find a hook for it.',
      none: 'Hands empty, face bright. I will take the face.',
    },
    given: 'Noted. A bright spell is expected from your side.',
    done: '{name}. "{what}" is done, and the street has been lighter by one shade since.',
    recall: {
      'folk:odile-lamps': '{name}. Your three lamps still show from here. Small, steady, west of everything.',
      'folk:odile-meter': '{name}. The door you freed is holding its light. I check it on every round.',
      gift: '{name}. The {what} is still with me. It has not dimmed.',
      brought: '{name}. The {what} you carried over was the warm part of a long evening.',
    },
    take: {
      'folk:juno-bouquet': 'Flowers. I do not keep flowers. I keep them out of the draught, by the warm lamp. There.',
      'folk:fitch-round': 'The paper. Thin today. Good. No news is clear weather.',
      'folk:imani-tea': 'I am fine. It is hot. It is very good. Tell her I said I was fine.',
      other: 'For me. Put it under the lamp, where I can see it.',
    },
    bye: ['Clear ahead. Mind the third step, it is dim.', 'Go well. I leave the light on. That is the job.'],
  },

  juno: {
    first: [
      'Hello, you! Would you say you are more of a daisy, or something with thorns? I am Juno.',
      'Is this your first evening here? It shows, did you know? Like a tulip. I am Juno Fennimore.',
      'Do you smell that? Neon and freesia. And who might you be? I am Juno, I sell the freesia part.',
    ],
    greet: [
      'There you are again! Is it the flowers, or is it me?',
      'Did you know Ida Arkwright once put a label on a crack in the pavement for me? It says NOT YET. Is that not hopeful?',
      '{name}! Did you know the marigolds turn when you come round the corner?',
      '{name}, my dear, shall I pretend I was not watching for you?',
      '{name}! Where have you been so long? Do you know a fern unrolled in the meantime?',
    ],
    talk: [
      ['Everything I sell was raised under neon. Do you think a rose knows the difference?', 'The rose looks happy to me.', 'Then would you tell her? She never believes me.'],
      ['Somebody bought one single carnation and ran. Love, or an apology, what would you say?', 'Both, I hope.', 'Both! Is that not what carnations are for?'],
      ['Would you call that a mistake, or a snapdragon? I planted beans.', 'A snapdragon, clearly.', 'You see? Why does nobody else say that?'],
      ['Do you ever talk to plants? I ask because mine have started to interrupt.', 'What do they say?', 'More light, what else? Were you never a seedling?'],
      ['What would you put in the window of a person who says they do not like flowers?', 'A cactus.', 'A cactus! Is that not a flower with good boundaries?'],
      ['The sun has not moved in years. Do sunflowers get a stiff neck, do you think?', 'Give them a scarf.', 'Coco would sew one, would she not? In yellow?'],
    ],
    friend: [
      'Can I tell you what I look for? One flower that grew here by itself. Nobody planted it. Is that foolish?',
      'Did you know I was fired from a flower shop? I would not sell lilies to a man who was only angry. Would you?',
      'Do you know what I do when it is quiet? I check the cracks in the pavement. All of them. Would you look, too?',
    ],
    close: 'I found a green tip by the canal once and told nobody. It was a bottle. I cried, can you imagine? You are the first to know.',
    pals: {
      coco: 'Coco? Have you seen that hair? An orchid with opinions! Who else could tell me the truth and leave me taller?',
      osric: 'Dear Osric! He draws gardens he has never smelled. Should somebody not push him through a door with a sprig of mint?',
    },
    grey: [
      'Have you ever smelled a Collector? Nothing! Not even soap! Who trusts a person without a smell?',
      'They wanted a coin for looking at my stall. Looking! Do you know what I sold them? A nettle. Was that wrong?',
    ],
    gift: {
      ask: 'For me? Is it alive? Does it want water?',
      liked: 'Oh! Do you know what this is to me? It is a seed that forgot to be small! Thank you, thank you!',
      plain: 'Is that not lovely of you? It can stand between the asters, can it not? They like company.',
      none: 'Empty hands? Would you believe that violets come the same way, with nothing, and everybody is glad?',
    },
    given: 'You will? Did I not tell the daisies you would?',
    done: '{name}! "{what}", do you remember? I do, every time I water the pots. Is that not nice?',
    recall: {
      'folk:juno-plants': '{name}! Are your five plants well? Do they lean towards you now, or still towards the lamps?',
      'folk:juno-bouquet': '{name}! Did you know the bouquet you carried is standing in water? And they said they do not like flowers?',
      gift: '{name}! Have you seen where the {what} stands? Right beside the snapdragons, can you see it?',
      brought: '{name}! Shall I tell you who still thinks about the {what} you brought me? Who do you think?',
    },
    take: {
      'folk:fitch-round': 'The paper! Will you read me the weather? No? Is it dusk again? How did I guess?',
      other: 'For me? Truly? Would you put it there, by the forget-me-nots?',
    },
    bye: ['Off you go! You will come back before the tulips close, will you not?', 'Must you? Take the smell with you, will you? It is free!'],
  },

  osric: {
    first: [
      'Good evening! Osric Plumb, maps. That street behind you is forty-one steps long. I am told.',
      'A traveller! Excellent. I draw places, precisely, from a chair. Osric Plumb, at your service. Seated.',
      'Welcome! You are here. It says so on every map I sell. Osric Plumb. I have never been anywhere else.',
    ],
    greet: [
      'You have come from a door, I can tell by the dust. Splendid dust. Do not tell me the colour. Tell me the colour.',
      'My best map? Ida Arkwright went through a door for me and counted. Four hundred and six steps, and one cat. The cat is to scale. I am told.',
      '{name}! I have left a margin for whatever you saw today.',
      '{name}, sit, sit. On every map I draw now there is a small figure that goes first. Guess who. I do.',
      '{name}! Days without a report. I had to draw your whole journey myself. There were sea caves. I assume.',
    ],
    talk: [
      ['There is a world with a staircase that ends in the sky. Very well made. Somebody told me.', 'It might still be growing.', 'Growing! I shall draw it in pencil, then.'],
      ['The canal is eleven metres wide at the bend. I measured it with my eyes shut. They were shut because of the canal.', 'You could just look.', 'One thing at a time. I bought a taller chair.'],
      ['North is up on my maps. A gentleman complained that up was up. We are no longer in contact.', 'He has a point.', 'Everybody has a point. A map is what you do between them.'],
      ['I sold a map of a world today, and the buyer had built it. He said I had the bridge right. I had to sit down. I was sitting.', 'So you are good at this.', 'I have been told. For once I was there when it was said.'],
      ['Doors make me dizzy. The city is on this side, and on that side there is all of it. All of it! In a frame!', 'You get used to it.', 'So the brochure says. I wrote the brochure.'],
      ['A good legend explains the signs. Triangle, hill. Wavy line, water. Small cross, here I would turn round.', 'How many crosses are there?', 'At the moment the map is chiefly crosses.'],
    ],
    friend: [
      'I once put one foot through a door. The left. It was warmer there. I have drawn that spot nineteen times.',
      'I want to see one of my hills. Only one. To know whether I was kind to it.',
      'My father sold maps, too. Of the street we lived in. He sold one. To me. I still use it.',
    ],
    close: 'When I do go through a door, I would like somebody beside me who does not say it is easy. I had you in mind. In ink.',
    pals: {
      fitch: 'Fitch brings me the paper and I tell him where it happened. I am usually right about the street. Not the city.',
      juno: 'Juno asked for a map of places where something could grow. I sold her a blank sheet. She was delighted. She paid.',
    },
    grey: [
      'The Collectors have a map with prices instead of names. I have seen it. A shocking use of paper.',
      'They walk in straight lines, those grey gentlemen. A straight line is what you draw when you have not looked.',
    ],
    gift: {
      ask: 'Something from out there? Turn it slowly. I should like to see its north side.',
      liked: 'This has seen distance! One can tell by the edges. I shall keep it beside the good ink. Thank you. Truly.',
      plain: 'How thoughtful. It will hold down the corner of the map that always curls. A post of trust.',
      none: 'Nothing at all? Describe something, then. That has been enough for me for years.',
    },
    given: 'Marvellous. I shall be with you the whole way. From here.',
    done: '{name}! "{what}" is on the map now. A small flag. I nearly drew it to scale.',
    recall: {
      'folk:osric-visit': '{name}! The two places you looked at for me are inked in. I visit them every evening, with one finger.',
      'folk:osric-sign': '{name}! You signed a guest book and I drew that world with a firm line. It has not smudged.',
      gift: '{name}! The {what} is holding down the south-east. It has never been so flat.',
      brought: '{name}! I have marked the spot where you handed me the {what}. You are standing on it.',
    },
    take: {
      'folk:juno-bouquet': 'Flowers? I do not care for flowers. Are these from a real field? I shall draw them before they notice.',
      'folk:fitch-round': 'The paper, at last! I shall read about the far side of the street. A foreign correspondent!',
      other: 'Delivered by hand! From how far? Do not say. Roughly, how far?',
    },
    bye: ['Safe travels! Straight on and then left, I am told.', 'Go and see something. Then come and exaggerate a little.'],
  },

  lull: {
    first: [
      'Evening. Lull. Captain. The boat is late. Some years late. Stand easy.',
      'New face on the quay. Good. Captain Lull. I would offer you a crossing. No ferry. So. Have a chat.',
      'Mind the kerb. It drops off deep there. Captain Lull. Welcome ashore.',
    ],
    greet: [
      'You again. Tide brings what it likes.',
      'Evening. One ticket sold so far. To Ida Arkwright. Told her there is no boat. She said, then I am early.',
      '{name}. Come alongside.',
      '{name}. Saw your lights a long way off. Good to have you in harbour.',
      '{name}. Long voyage, that was. Kept your mooring free.',
    ],
    talk: [
      ['A canal. Two bridges. Three boats, and each of them is somebody\'s house. No ferry. Somebody ordered these in the wrong sequence.', 'We could build you a boat.', 'We could. Aye. Say that again some time. Slower.'],
      ['The tram has a bell. A ship has a bell. That is where it ends. A tram cannot drift.', 'You could take the tram.', 'I have. I stood at the front. It did not help.'],
      ['Wet street, last light. If you look at it sideways. That is open sea.', 'I can nearly see it.', 'Nearly is how every sailor starts.'],
      ['Pigeons are gulls that settled down. I do not judge. Pell would hear of it.', 'You miss the gulls.', 'They stole my lunch nine years running. Aye. I miss them.'],
      ['People ask what a ferryman does without a ferry. I tell them. I wait. Professionally.', 'Is it hard?', 'The first year. After that you get the shoulders for it.'],
      ['There is a swell under this whole city. Stand still. There. That was one.', 'I felt it.', 'Most say that to be polite. You put your feet right. You felt it.'],
    ],
    friend: [
      'The licence came. The uniform came. The canal came. I open the letterbox every evening. For the boat.',
      'I get seasick. Always did. Never told a passenger. A captain looks at the horizon and says fine weather.',
      'I built a small one. In a bottle. It is in there now. Better kept than any ship I had.',
    ],
    close: 'When the ferry comes. First crossing. No ticket, no crowd. You, me, and whatever the light is doing. That seat is yours.',
    pals: {
      tam: 'Tam feeds me. Says nobody drowned on a full stomach. Not true. But the noodles are good.',
      pell: 'Pell and I. We sit. He looks up, I look out. Between us we have the whole view.',
    },
    grey: [
      'Collectors. Seen the type. They charge you for the plank. Then for the water.',
      'Grey fellows never look at the sky. That is how you beat them. Come from behind. Quiet, like fog.',
    ],
    gift: {
      ask: 'Cargo. For me. Well. Bring it aboard.',
      liked: 'Now that. That goes in the cabin. When there is a cabin. Best cargo I had in years.',
      plain: 'Good of you. Everything has a use at sea. We will find out what.',
      none: 'Empty hold. No shame. Every ship leaves port that way, some mornings.',
    },
    given: 'Fair wind, then. I will be here. As ever.',
    done: '{name}. "{what}". It stands in the log. Good sailing, I wrote.',
    recall: {
      'folk:lull-float': '{name}. You went aboard The Float. I can tell. You still sway a little.',
      'folk:lull-light': '{name}. You landed in the dark at First Light. I tell people about that. Slowly.',
      gift: '{name}. The {what} is stowed. Dry and safe. I look in on it.',
      brought: '{name}. That {what} you brought over. Carried steady. I noticed.',
    },
    take: {
      'folk:juno-bouquet': 'Flowers. On a working quay. No use for them. Give them here before they get cold.',
      'folk:fitch-round': 'Paper. No shipping news. Again. I will read it twice, to be sure.',
      'folk:tam-soup': 'I am on watch. I do not eat on watch. That is dumplings. Hand it over.',
      other: 'Delivery. By hand, over dry land. That is hard. Thank you.',
    },
    bye: ['Fair winds. Keep the light on your left.', 'Go on, then. Tide waits for nobody. I do.'],
  },

  ansel: {
    first: [
      'You took 4 seconds to say hello. Average is 6. Ansel Verge, clocks.',
      'It is 1 minute to something. It has been for years. Ansel Verge, clockmaker.',
      'One new person, 0 watches. I notice wrists. Ansel Verge. We can work on that.',
    ],
    greet: [
      'You are 7 seconds later than I guessed. I guess for 1 hour each evening.',
      '1 of my clocks was never right. Ida Arkwright took off its hands. Now it is never wrong, she said. I have checked it 300 times. True.',
      '{name}. 9 seconds early. Do not let it go to your head.',
      '{name}. I set 1 clock to the time you usually come. It is the only one that is right.',
      '{name}. You were gone for days. I counted 3 and then hid the calendar.',
    ],
    talk: [
      ['I own 212 clocks and they give me 212 opinions.', 'Which one do you trust?', 'Number 40. It stopped. It is right 2 times a day and never argues.'],
      ['A tram is due every 35 seconds. It comes after 34, or 35, or 36. That is not a timetable, that is jazz.', 'I like jazz.', 'So does 1 of my clocks. We had to separate them.'],
      ['A second is longer than people think. Watch. There. You could have said 3 kind words.', 'You look well today.', '4 words. In 1 second. That is waste. Thank you.'],
      ['The sun has stood 4.9 degrees over the horizon since it stopped. I measure it, in case it feels watched.', 'And does it?', 'It blinked once. It was a pigeon. That was 1 bad night.'],
      ['The evening the sun stopped, 1 kettle began to whistle below the terrace. In the same minute. I wrote both down.', 'Whose kettle was it?', 'Nobody came to take it off. It whistled for 19 minutes. It may be chance. A day has only 1440 minutes, and things have to share them.'],
      ['Eggs: 6 minutes. Tea: 4. A good apology: under 10 seconds, or it turns into a speech.', 'And a good joke?', '3 seconds, then 1 of silence. You are in it now.'],
    ],
    friend: [
      'I am waiting for 1 person who is exactly on time. Not for a reason. I should like to nod at somebody.',
      'I was born 2 weeks late. My mother told everybody. I have been catching up for 51 years.',
      'There is 1 clock I never wind. It shows the minute the sun stopped. I was looking at my shoes.',
    ],
    close: 'I have thrown away 1 stopwatch. The one I used on friends. You may take as long as you like. That is new for 1 of us.',
    pals: {
      teodor: 'Teodor says my workshop ticks in 7 keys. We sat there for 1 evening and nobody said a word. Perfect.',
      dot: 'Dot Marlowe presses a button 9 times in 1 second. I built a machine to prove it. She broke it in 2.',
    },
    grey: [
      'A Collector counts his turns under his breath. Speak to him kindly and he is back at 1. I have done it 3 times.',
      'Amalgam charges by the minute. I asked whose minute. They sent 3 forms and no answer.',
    ],
    gift: {
      ask: 'A present. It is not my birthday. That is 1 of 364 good days for it.',
      liked: '1 moving part, at least. Listen to it. No, do not talk. 5 more seconds. Yes. Thank you.',
      plain: 'That is kind. It makes 0 noise. In my shop that will be a sensation for 1 week.',
      none: '2 hands, 0 parcels. The hands are punctual. That is something.',
    },
    given: 'Good. I am not timing you. I am timing you a little. 1 clock.',
    done: '{name}. "{what}": done, and entered on page 1. I do not write on page 1 lightly.',
    recall: {
      'folk:ansel-course': '{name}. Your time on the stairs still hangs over my bench. I check it 2 times a day. Still true.',
      'folk:ansel-race': '{name}. 1 honest finish, yours. I have framed the number. The frame is 2 millimetres off. I know.',
      gift: '{name}. The {what} has been with me for a while now. 0 complaints.',
      brought: '{name}. The {what} you brought came 11 seconds late. I kept it all the same. I keep it in view.',
    },
    take: {
      'folk:juno-bouquet': 'Flowers. 11 seconds late. I have no use for flowers. I have 1 vase. It was waiting.',
      'folk:fitch-round': 'Yesterday\'s paper, or tomorrow\'s? With this sun there is 1 answer. Thank you.',
      other: 'Delivered in person. 1 signature is not needed. I will remember the minute.',
    },
    bye: ['Goodbye took you 2 seconds. Very decent.', 'Go. You have 1 evening. It is a long one.'],
  },

  imani: {
    first: [
      'You have just arrived, and you have not eaten. Sit when you find a chair. I am Imani Vesper.',
      'Stand still. Good. Nothing broken. Imani Vesper, night nurse. You are doing fine.',
      'You came down those steps too fast. Breathe. There. I am Imani. Now we have met properly.',
    ],
    greet: [
      'Shoulders down. Lower. That is better. Good evening.',
      'Back again. Good. Ida Arkwright once mended my shoe while I stood in it. She did not ask me to sit. You, however. Sit.',
      '{name}. You look brighter than last time. Keep doing whatever that was.',
      '{name}. Come here, out of the draught. I saved you the quiet side of the lamp.',
      '{name}. That was too long. You are well, I can see it. Do not do that again.',
    ],
    talk: [
      ['You are tired. Sit. Good. Now drink something.', 'I am really not tired.', 'Your left foot says otherwise. I listen to feet.'],
      ['Everybody in this city says one more minute. Nobody ever says which one.', 'One more minute.', 'I heard that. Two. Take two.'],
      ['I had a patient who could not sleep because it never gets dark. I drew him a moon. On the wall, with chalk.', 'Did it work?', 'He snored. The moon is still there. Leave it.'],
      ['Hands out. Show me. Paint, dust, one small scratch. You have been building. That is a healthy colour.', 'It does not hurt.', 'It is not meant to. It is meant to be washed.'],
      ['People apologise to me for being ill. Do not ever do that. Bring it here, say what it is, sit down.', 'And if it is nothing?', 'Then we have had a sit down. That is the best nothing there is.'],
      ['Slow steps on wet stone. I have bandaged enough elbows for one evening, and the evening is not over.', 'It never is.', 'Exactly. So pace yourself.'],
    ],
    friend: [
      'I have not sat down since the sun stopped. I am waiting for the end of my shift. You see the difficulty.',
      'I count the lit windows on my way. It tells me who is awake. I know whom to be quiet for.',
      'I wanted to be a dancer. I have the feet for it. I use them to get to people. It is close enough.',
    ],
    close: 'Once I sat down. On the canal steps, for eleven breaths, when nobody was looking. Next time you will sit beside me.',
    pals: {
      odile: 'Odile says she is fine in the voice of a weather report. Watch her hands. When they are cold, bring tea.',
      dot: 'Dot Marlowe has a wrist like a door hinge. I told her to rest it. She beat me at cards with the other one.',
    },
    grey: [
      'The Collectors do not sleep enough. It is no excuse. It is a diagnosis.',
      'When the grey coats come, stay near somebody. One talks, one works. Nobody does that alone, and nobody runs on wet stone.',
    ],
    gift: {
      ask: 'You carried something all this way. Put it down before you tell me.',
      liked: 'Something warm to have about. You have been listening. I am keeping this one for myself. Do not look so surprised.',
      plain: 'Thank you. That was a good thought, and good thoughts are half of getting well.',
      none: 'You have nothing with you. Good. Rest the arms. Come as you are.',
    },
    given: 'Good. Do it slowly, and do it once. I will be here, standing.',
    done: '{name}. "{what}": you did that, and you did it kindly. Now you may rest.',
    recall: {
      'folk:imani-sit': '{name}. You sat down when I asked. Do you know how few people do. Do it again today.',
      'folk:imani-tea': '{name}. Odile\'s hands were warm all evening after that tea. You did that.',
      gift: '{name}. The {what} is on my shelf, where I pass it on every round. It helps.',
      brought: '{name}. You brought me the {what} yourself instead of leaving it. That was the medicine.',
    },
    take: {
      'folk:juno-bouquet': 'I have no time for flowers. Give them here. They need water, and so do you.',
      'folk:fitch-round': 'The paper. I read it standing. Good, nobody hurt. Best headline there is.',
      other: 'You walked all the way with this. Thank you. Now stand on the other foot.',
    },
    bye: ['Go gently. Drink water. Both of those are orders.', 'You are free to go. Come back before you are worn out, not after.'],
  },

  pell: {
    first: [
      'Do not move. Number twelve is behind you, on duty. There. Old Pell. I run the pigeons.',
      'Visitor! At ease, everybody. That was for the birds. I am Pell. You may stand as you like.',
      'You have a kind sort of shoulder. The staff will want to sit on it. Pell, pigeon keeper.',
    ],
    greet: [
      'Number nine is on leave. Family matter. A roof.',
      'Back for inspection? Everybody present, except those who are not.',
      '{name}. Number four stood up when you came. Number four has never stood up for me.',
      '{name}, my friend. I have put you on the staff list. No wage. Good view.',
      '{name}! The staff had begun to ask. Number seven wrote you off. I have spoken to number seven.',
    ],
    talk: [
      ['Number six was promoted. He is now in charge of the fountain. Nobody has told the fountain. He is very busy.', 'Give him my regards.', 'In writing, if you can. He is like that since the promotion.'],
      ['The young ones think a statue is a chair. I say nothing. It is a chair.', 'What does the statue say?', 'It has never complained. That is what I call a colleague.'],
      ['We hold a meeting every evening on the wire. Nobody speaks first. It can take hours.', 'What is it about?', 'Bread, on paper. Really it is about being together.'],
      ['Number eleven refuses to fly. He takes the tram. He has his own seat.', 'Does he pay?', 'There is no conductor. He looks at the driver\'s desk. One eye. That has always been enough.'],
      ['Feathers up means rain, feathers down means crumbs. It never rains upwards, so we stay hopeful.', 'I brought no crumbs.', 'They know. They like you regardless. It is on file.'],
      ['I tried ranks with braid. They ate the braid. Now rank is a matter of bearing.', 'Which rank am I?', 'Visiting officer. You may be cooed at.'],
    ],
    friend: [
      'My best one left with a letter to Ida Arkwright. Number one. She will be looking for the address. She does not give up.',
      'I leave the loft open on her side. It draws. My knees complain. I let them.',
      'I cannot stand heights. Fifty years of pigeons, and I send them up there with my eyes shut.',
    ],
    close: 'The letter said thank you. Nothing else. Took me a year to write. If number one lands on you some day, do not make a fuss.',
    pals: {
      lull: 'The captain and I have sat on that wall since before the wall. He is a gull person. We do not mention it.',
      fitch: 'Fitch wanted to print the pigeons\' opinion. I arranged an interview. Number three ate the notebook. Fair comment.',
    },
    grey: [
      'The grey gentlemen asked for a list of all pigeons, by number. They are numbered themselves. I felt almost sorry.',
      'When the Collectors come, the staff takes the roof. That is no retreat. That is supervision.',
    ],
    gift: {
      ask: 'Is it for me or for the staff? Say it quietly. They are listening.',
      liked: 'Oh, that is first quality. Attention, everybody! Look what we have. Number two is weeping. It may be a cold.',
      plain: 'Much obliged. It goes to the loft. Somebody will sit on it, and that is praise.',
      none: 'Nothing today. Quite all right. Number five brings me nothing every day and he is a senior.',
    },
    given: 'Good. I shall tell the staff. They will watch from above, but in a friendly way.',
    done: '{name}. "{what}". The staff has voted. You get a perch.',
    recall: {
      'folk:pell-grain': '{name}! Since you did the breakfast, they compare. My throw is too narrow, it seems.',
      'folk:pell-look': '{name}. You looked for number one through the big glass. Somebody looked. That counted.',
      gift: '{name}. The {what} hangs in the loft. Number eight guards it. Number eight sleeps, but near it.',
      brought: '{name}. The {what} you brought was signed for by number two. One footprint. All in order.',
    },
    take: {
      'folk:juno-bouquet': 'Flowers. I am no flower person. Number six, put these on my desk. Gently, man.',
      'folk:fitch-round': 'The paper! First I read it, then we line the loft with it. Nobody else reads it so thoroughly.',
      other: 'Post! On foot! The staff is a little hurt, but it will learn from you.',
    },
    bye: ['Dismissed. With honours. Mind your head, number three aims badly.', 'Off you go. Somebody will keep an eye on you. Probably the left.'],
  },
};

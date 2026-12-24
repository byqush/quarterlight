// What the other seven say: Coco, Big Tam, Dot, Fitch, Teodor, Gus and Wren. The shape is described in index.js, the voices in shared/people.js.
// Fitch never claims that something happened: true news come from server/talk.js, which hears the events of this server.
// Five of them tell a small thing Ida did for them. Tam keeps her bowl warm, and Dot does not say the name that stands above hers.

export const SOUTH = {
  coco: {
    first: [
      'Turn round. Hm. The shoes are lying about the trousers. I forgive both. Coco Bastide, tailor.',
      'Somebody dressed you in a hurry, and it was you. We will mend that. Coco Bastide.',
      'New silhouette on my street. Loose at the seams, good shoulder. I am Coco. I can work with this.',
    ],
    greet: [
      'You again, in that. I had nearly recovered. Come closer.',
      'Chin up. Ida Arkwright sharpened these scissors. One test cut, and she asked who had used them on paper. I blushed down to the lining.',
      '{name}. You walked in like velvet today. Do not ask me what you walked in like before.',
      '{name}, darling. Everybody else is lining. You are the coat.',
      '{name}! Days! I had to look at grey people. Stand there and be a colour for a moment.',
    ],
    talk: [
      ['That collar is a mistake. Keep it. It is yours.', 'I like this collar.', 'Then it is no mistake, it is a style. The cut is the same.'],
      ['Buttons are punctuation. You are wearing a very long sentence.', 'And zips?', 'A zip is an interruption. Sometimes one has to interrupt.'],
      ['A hat is a decision above the eyes. Most people decide nothing and call it hair.', 'I will think about a hat.', 'Do not think. Put it on and let the others think.'],
      ['I cut a sleeve too short this evening. Now it is a summer coat. We have no summer. It will be exclusive.', 'I would wear that.', 'You would. That is why I speak to you.'],
      ['Pockets tell me everything. Yours are full of building dust. That is a good family of dust.', 'I was making a world.', 'It shows. It suits you better than the shirt.'],
      ['Stripes going up, you are a tower. Stripes across, you are a sofa. Both are welcome at parties.', 'What am I today?', 'A sofa that is about to stand up. Magnificent.'],
    ],
    friend: [
      'I sewed uniforms for Amalgam. One season. Grey thread, grey needle. I quit in a yellow coat and never took it off, inside.',
      'I am making one coat for nobody in particular. Every brave scrap goes in. It is not finished. Nobody is brave enough yet.',
      'When a client cries in the mirror, I say it is the light. It is never the light. It is the first time they looked.',
    ],
    close: 'I cannot sew for myself. My hands shake when it is me. If I ever ask you to hold the pins, you will know what that means.',
    pals: {
      juno: 'Juno wears dungarees and gets away with it. It is the freckles. One cannot buy freckles. I have tried in linen.',
      gus: 'Gus owns one shirt and eleven opinions about letters. I adore him. I would burn the shirt.',
    },
    grey: [
      'Grey is not a colour. It is an opinion of Amalgam, and the opinion is badly cut.',
      'Look at a Collector\'s back. No darts, no shape, a sack with a number. One tug at that bag and the whole thing hangs crooked.',
    ],
    gift: {
      ask: 'A parcel. Badly wrapped. I like it already.',
      liked: 'Oh, that is wrong in every direction. I shall wear it until it is right. You have an eye. Two, even.',
      plain: 'Not my cut. But the gesture sits perfectly. I will keep it where the pins are.',
      none: 'Nothing in the hands, nothing up the sleeve. A minimalist. It is brave, in its way.',
    },
    given: 'Good. Go. Shoulders back, the favour will follow.',
    done: '{name}. "{what}". Finished cleanly, no loose thread. I notice such things for a living.',
    recall: {
      'folk:coco-dress': '{name}! You put something on because you meant it. The street has been standing straighter since.',
      'folk:coco-dye': '{name}! Is it still that colour? Good. If somebody complains, send them to me. With gloves.',
      gift: '{name}. The {what} hangs by the big mirror. People ask. I say nothing and look rich.',
      brought: '{name}. That {what} you delivered. I pretended not to care. It was a well-cut lie.',
    },
    take: {
      'folk:juno-bouquet': 'Flowers. How ordinary. In that yellow? With that green? Leave them. Leave them exactly like that.',
      'folk:fitch-round': 'The paper. Black on grey. No wonder nobody reads it. It makes a splendid pattern for a sleeve.',
      other: 'By hand, to my door. One could get used to that. The knot is a disaster. Thank you.',
    },
    bye: ['Go. Walk slowly, let them look.', 'Off with you. And that collar? Up.'],
  },

  tam: {
    first: [
      'New guest! KITCHEN! Somebody new! Sit! I am Tam! Big Tam! There is no small one!',
      'You! Yes! Hungry! I see it from here! Tam is the name, noodles is the game! Sit!',
      'Welcome! One stool free, always! I am Tam! The kitchen is also Tam! KITCHEN! ONE MORE!',
    ],
    greet: [
      'Ha! Back! Nobody comes once to Tam! Sit!',
      'One regular, extra broth! Coming! Good evening!',
      '{name}! Kitchen! {name} is here! The good bowl!',
      '{name}! Family sits on this side! Mind the pot! Look at you! Eat!',
      '{name}! So long! I cooked for you every evening! I had to eat it myself! Look at me!',
    ],
    talk: [
      ['One bowl, big, for the thin one! Sit!', 'I ate already!', 'Then this is the second one! The second is where it gets good!'],
      ['Secret of a good broth? Time! We have so much evening here, it cooks itself!', 'And the salt?', 'The salt! KITCHEN! WE FORGOT THE SALT! Good thing you came!'],
      ['A man asked for a table for one! I gave him a table for four and three neighbours! He stayed until closing!', 'You never close.', 'So he is still here! That is him! Wave!'],
      ['Chilli is not hot! Chilli is honest! The mouth is not used to it!', 'Not too honest for me, please.', 'One bowl, polite! For my friend here! Coming!'],
      ['I shout because the kitchen is far away! It is me! I am the kitchen! But the habit stays!', 'It is a friendly shout.', 'That is the ladle! It makes everything sound round!'],
      ['Slurp! Out loud! A quiet noodle is a sad noodle!', 'SLURP!', 'THAT! Did you hear it, kitchen? There is applause in the back!'],
    ],
    friend: [
      'I keep one bowl warm for Ida! Every evening! She does not like crowds! Good! A bowl is no crowd! It is ready when she is.',
      'I was so shy as a boy I could not order! Not one word! So I learned to cook! Then I got loud. In that order.',
      'Sometimes the stools are empty. Then I shout an order anyway. Somebody walking past hears there is life in here!',
    ],
    close: 'Come close, I say this quietly. The recipe is from my mother. She never wrote it down. I am afraid to forget it. Taste with me sometimes.',
    pals: {
      lull: 'The captain! Says he is on watch! Watching what? My pot! Eats like three men and thanks me with one eyebrow!',
      wren: 'Wren fixed my fan! Now it blows, it sings, and it follows me home! I did not ask for that! I feed it!',
    },
    grey: [
      'Collector sat here once! Counted his coins, counted my stools! I gave him soup! He nearly smiled! Then he put a meter on the pot!',
      'You see grey coats, you shout! Loud! Shouting is free! They hate everything that is free!',
    ],
    gift: {
      ask: 'For ME? In front of the whole kitchen? Show, show!',
      liked: 'HA! Look at that! KITCHEN! COME AND LOOK! This goes over the stove where everybody sees it! You! Double noodles!',
      plain: 'For Tam! You thought of Tam! I put it next to the bowls! Everybody will ask, and I will tell them!',
      none: 'Empty hands? Perfect! Hands are for bowls! Here, hold this one!',
    },
    given: 'YES! That is a word! Go, go, and come back hungry!',
    done: '{name}! "{what}"! I told the whole counter! They clapped with their chopsticks!',
    recall: {
      'folk:tam-soup': '{name}! The captain brought the bowl back! CLEAN! He washed it! In all these years! You did that!',
      'folk:tam-market': '{name}! You bought something and the whole market walked taller! I saw it from here! I see everything over soup!',
      gift: '{name}! The {what}! Still over the stove! It smells of ginger now! It is happy!',
      brought: '{name}! You with the {what}! Fast feet, warm heart, no lid! Best delivery of the evening!',
    },
    take: {
      'folk:juno-bouquet': 'Flowers? I am no flower man! Are they to eat? No? Good! They get the best stool!',
      'folk:fitch-round': 'The paper! Thin like a rice noodle! I read it over the steam, then the letters come loose!',
      other: 'Delivery for Tam? Usually Tam delivers! Ha! World upside down! Thank you!',
    },
    bye: ['Go! Full? No? Then come back! KITCHEN! KEEP IT WARM!', 'Bye bye! The stool stays free! That one! Yours!'],
  },

  dot: {
    first: [
      'New thumbs. Let me see them. Oh, sweetheart. Well, everybody starts somewhere. Dot Marlowe, champion.',
      'You are standing in my light, love. Stay, it is an improvement. Dot Marlowe. Retired. Twice.',
      'Look at you, all shiny. I have had scores older than you. Dot Marlowe. You may call me Dot.',
    ],
    greet: [
      'Still here? Good. I like a slow learner with stamina.',
      'Evening, sweetheart. You blinked. I would have had you there.',
      '{name}. How are the thumbs? Do not tell me. I watch.',
      '{name}, pet. Sit with an old woman and let her win something.',
      '{name}! I thought you had found somebody easier to lose to. There is nobody. Come here.',
    ],
    talk: [
      ['Cute hands. Slow, but cute.', 'Faster than you think.', 'Everything is faster than I think, love. That is why I do not think.'],
      ['I retired once at the top. It was so boring I came back to retire properly.', 'And the second time?', 'Knees. The thumbs are still under contract.'],
      ['Young people press all the buttons. One button, sweetheart. The right one. Then you wait and look innocent.', 'I press them all.', 'I know. I hear you from here. Like hail.'],
      ['Three letters, that is all you get on a cabinet. I have known poets who needed more to say less.', 'What are yours?', 'D, O, T. My mother planned ahead.'],
      ['I knit between games. This scarf has nine lives and one row where I lost.', 'Which row?', 'The angry one. Best wool in the whole thing.'],
      ['Losing is like cold tea. You can stand there and complain, or you can make a new cup.', 'I hate cold tea.', 'Good. Hate it properly, and then put the kettle on.'],
    ],
    friend: [
      'I was on every old cabinet in this city, love. Always second. Always under the same name. Then somebody wiped the scores. Hers, nobody dared.',
      'I do not want the top line, pet. I want to see the face of whoever beats me. I would buy them a cake.',
      'My husband never beat me once. In forty years I let him win one time. He knew. He was so angry. Lovely man.',
    ],
    close: 'My eyes are going, love. I play by ear now, mostly. You did not notice, did you? That is the best score I ever had.',
    pals: {
      ansel: 'Ansel timed my thumb and went pale. Sweet man. He brings me batteries the way others bring chocolates.',
      imani: 'Imani tells me to rest the wrist. I tell her to rest the everything else. Neither of us listens. That is friendship.',
    },
    grey: [
      'Collectors? No reflexes. They press start and read the instructions.',
      'They put a meter on my favourite cabinet once. I played one hour on one coin. He had to stand there. He wept, a little.',
    ],
    gift: {
      ask: 'For me? What did you break, sweetheart?',
      liked: 'Now that is a prize. I have a shelf for prizes. I will push a cup aside. Not a small one, either.',
      plain: 'Bless you. I will put it with the grandchildren\'s drawings. That is the top shelf, mind.',
      none: 'Nothing? Then give me a good excuse. I collect those as well.',
    },
    given: 'That is the spirit. Do not hurry. Well. Hurry a bit.',
    done: '{name}. "{what}". Not bad for a beginner. I told everybody it was my training.',
    recall: {
      'folk:dot-score': '{name}! Your three letters are on a cabinet now. I look down on them every evening. With love.',
      'folk:dot-waves': '{name}! You held your ground in the yard. Both arms still on. I checked when you came round the corner.',
      gift: '{name}. The {what} stands between two cups. The cups look cheap now. Your fault.',
      brought: '{name}. You brought me that {what} without dropping it. With those hands. I was moved.',
    },
    take: {
      'folk:juno-bouquet': 'Flowers? At my age? I prefer trophies. Hm. They do look a bit like a trophy. Give here.',
      'folk:fitch-round': 'The paper. If I am not in it, it is no news. If I am, it is old news. Thank you, pet.',
      other: 'Look at that, room service. You get a point for style. One.',
    },
    bye: ['Go on, go and lose to somebody. It builds character.', 'Off you trot. Thumbs warm, sweetheart.'],
  },

  fitch: {
    first: [
      'STRANGER IN THE CITY! Correction: we have just met, so not a stranger! Fitch! I sell the paper!',
      'BIG WELCOME ON THE SQUARE! Correction: medium. It is only me. I am Fitch, I print what is true!',
      'YOU! ARE! HERE! I checked. It is the safest headline of the day. Fitch, papers!',
    ],
    greet: [
      'READER RETURNS! Correction: you may not have read it. You did return, though!',
      'OLD NEWS, STILL TRUE! Ida Arkwright found a mistake on page two! She told me quietly! I printed it LOUD! Best correction ever!',
      '{name} SEEN ON THE SQUARE! By me! Just now! That is a source!',
      '{name}! EXCLUSIVE! I saved you the only copy without a fold! Correction: one fold!',
      'WHERE WAS {name}? Paper asks for days! Correction: I asked. The paper is me!',
    ],
    talk: [
      ['PAPER THIN AGAIN! Correction: thin, but every word of it is so!', 'I like it thin.', 'READER SATISFIED! May I print that? I need a second source!'],
      ['SUN DOES NOT SET! I have run that one before! It is still right! It is always right! It is so boring!', 'Then print something else.', 'RUMOURS REFUSED BY PAPER! That is something else! And true!'],
      ['TRAM FLIES! I waited a whole evening for that headline! In the west! Over the roofs! And it is TRUE!', 'I have seen it go up.', 'A WITNESS! Correction: my first witness! Sign here! Here, too!'],
      ['SHOE LACE OPEN! That is mine. Small news is news, too!', 'Tie it, then.', 'SHOE LACE CLOSED! Two editions in one minute! What a day!'],
      ['QUESTION OF THE DAY: do pigeons read? Pell says yes! I need to see one turn a page!', 'They mostly eat it.', 'READERS DEVOUR PAPER! Finally a headline I can prove!'],
      ['I can shout in capitals and in small letters! hear that? that was small letters!', 'I hardly heard it.', 'PAPER TOO QUIET, SAYS READER! Fixed! Do you see how fast we are?'],
    ],
    friend: [
      'I want one true headline every day. Big. True. Both! One of the two is easy, that is what is wrong with papers.',
      'I made one up once. A small one. Somebody was happy about it for a week. Then I had to tell him. NEVER AGAIN. No correction.',
      'I cannot spell very well! Gus checks the big letters! That is off the record! Do you know what off the record means?',
    ],
    close: 'Off the record: the paper has one subscriber. It is me. If you were number two, I would not even shout it. I would just know.',
    pals: {
      osric: 'MAP SELLER STAYS IN CHAIR! He tells me the street, I tell him the news! Together we have been everywhere! Nearly!',
      pell: 'PIGEON KEEPER WILL NOT COMMENT! Number three ate my notebook! Number three did comment, in a way!',
    },
    grey: [
      'COLLECTORS OFFER MONEY FOR GOOD HEADLINE! Paper says no! Correction: paper said it from behind a bin!',
      'GREY COATS CARRY BAGS WITH A CORD AT THE BACK! I only print what I have seen! I have seen the cord!',
    ],
    gift: {
      ask: 'PARCEL SIGHTED! Contents unknown! I will not guess! I never guess! What is it?',
      liked: 'PAPER SELLER SPEECHLESS! Correction: obviously not! But nearly! That is exactly right for the office!',
      plain: 'KIND ACT ON THE SQUARE! One witness! Me! Thank you! It goes on the front page of my shelf!',
      none: 'HANDS EMPTY! Correction: hands friendly! That is worth a line, too!',
    },
    given: 'PROMISE MADE! I print it when it is done! Not a minute before!',
    done: '{name} KEEPS WORD! "{what}"! I waited until it was true! Now it is!',
    recall: {
      'folk:fitch-round': '{name}! THREE PAPERS, THREE READERS! I still have the list! It is my best list!',
      'folk:fitch-like': '{name}! You liked a world and said so! KINDNESS IN PRINT! I read it to myself sometimes!',
      gift: '{name}! THE {what} IS STILL HERE! I check every evening! Correction: twice!',
      brought: '{name}! THE {what} ARRIVED! That was you! I never forget a source!',
    },
    take: {
      'folk:juno-bouquet': 'FLOWERS FOR PAPER BOY! I do not like flowers! Correction! I do not like that you saw my face just now!',
      other: 'SPECIAL DELIVERY! For the one who delivers! WORLD TURNED ROUND! Correction: only the parcel! Thanks!',
    },
    bye: ['READER LEAVES! Correction: reader will be back!', 'THAT IS ALL! Until something is true again!'],
  },

  teodor: {
    first: [
      'Your steps come in fours, with a small rest. New shoes, or a new city. Teodor Rosin. I make violins.',
      'Wait. Say that again, only the first word. Yes. A warm D. Good evening. I am Teodor.',
      'I heard you before I saw you. You sound like a door that opens. Teodor Rosin, violins.',
    ],
    greet: [
      'Those steps again. The second one is always the softer. Good evening.',
      'Ida Arkwright oiled my door and asked which squeak I would miss. The F. She left it in. It says that somebody is coming. Good evening.',
      '{name}. You are half a tone brighter today. Something went well.',
      '{name}. When you come round the corner, the square stops being out of tune.',
      '{name}. There was a long rest where you usually are. I am glad the piece goes on.',
    ],
    talk: [
      ['You walk in three-four. Somebody taught you to dance.', 'Nobody did.', 'Then you taught yourself. One hears that, too. It is freer.'],
      ['Rain on canvas is a drum. Rain on glass is a harp. Rain on Fitch is a headline.', 'And on you?', 'On me it is applause. I bow, a little.'],
      ['Wood remembers the tree for years. Play it kindly and it forgets the saw.', 'That is beautiful.', 'It is also glue. But mostly it is kindness.'],
      ['The tram sings a falling third when it brakes. It is homesick. I nod to it.', 'I always hear it now.', 'I am sorry. And you are welcome.'],
      ['Silence is not empty. Listen. That is the canal, breathing through its teeth.', 'I hear it.', 'You held your breath to do it. Good listeners always do.'],
      ['A cracked violin came in this evening. It does not want to be mended. It wants to be played softly.', 'Will you play it?', 'I hum beside it. We are at that stage.'],
    ],
    friend: [
      'The whole city hums one chord. I have written down every note of it. One is missing. It comes from under the Glass.',
      'I am a little deaf on the left. So I turn people to my right and they think I am bowing. It has made me popular.',
      'I made a violin that nobody may play. It is too loud when it is happy. I open the case sometimes and let it look.',
    ],
    close: 'I wrote down how you sound. Four bars, no title. I play it when the evening is long. Now you know what that tune is.',
    pals: {
      ansel: 'Ansel hears seconds, I hear what is between them. We agree on the coffee. It is ready at the same time.',
      coco: 'Coco\'s scissors go in five-eight. When they stop, something brave has just been cut in half.',
    },
    grey: [
      'The Collectors walk in step. There is no music in it. Only the bags give a small sound, at every second foot.',
      'When a marquee goes dark, its note goes with it. I feel the gap for days. Then somebody lights it, and I can sit down.',
    ],
    gift: {
      ask: 'Do not tell me what it is. Shake it once. Gently.',
      liked: 'It has a voice. Small, a bit rusty, honest. I will hang it where the wind can ask it things. Thank you.',
      plain: 'It is quiet. I like quiet things. They make room. Thank you, it was brought in a kind key.',
      none: 'Nothing in the hands, and still you came in on the beat. That will do very well.',
    },
    given: 'You said that without a tremble. I believe you.',
    done: '{name}. "{what}". I heard that it was done. The street resolved into a major chord.',
    recall: {
      'folk:teodor-band': '{name}. The little suitcase band played because you asked it to. I hummed the second voice.',
      'folk:teodor-drop': '{name}. You have heard the beat of nothing. Since then you pause before you speak. It suits you.',
      gift: '{name}. The {what} hangs by the window. It has found its note. Rather low.',
      brought: '{name}. The {what} you brought. I still have the sound of the paper in my ear.',
    },
    take: {
      'folk:juno-bouquet': 'I do not care for flowers. They are so quiet. Oh. No. These rustle. In G. Leave them with me.',
      'folk:fitch-round': 'The paper. I do not read it. I fold it. Listen to that crease. Lovely.',
      other: 'You carried this carefully. One hears it in the way you put it down.',
    },
    bye: ['Go softly. I will hear you for another forty steps.', 'Until later. End on the open string.'],
  },

  gus: {
    first: [
      'Hello has five letters. Hi has two. You are wordy. Gus Ampersand, signs.',
      'Gus Ampersand. Yes, like the sign. I was here first. Good evening.',
      'You read the sign before you looked at me. Correct order. Gus. Signwriter.',
    ],
    greet: [
      'You. Three letters. Always works.',
      'Evening. Ida Arkwright ordered five words and brought one back. PROBABLY. Eight letters. She did not need it, she said.',
      '{name}. That would look good over a door. I have thought about it.',
      '{name}. I keep a line free for you. Straight, no serifs.',
      '{name}. Long gap. In lettering we call that a mistake. Here I will let it stand.',
    ],
    talk: [
      ['That was long. You could do it in five letters.', 'Which five?', 'Hello. The rest is decoration.'],
      ['Somebody ordered a sign that says OPEN. On a wall. No door. I painted it. It is the best thing on that street.', 'People must stop there.', 'They look for the door. One has started to build it.'],
      ['The S is the hardest. Everybody thinks it is the Q. The Q is only an O that is leaving.', 'And the easiest?', 'I. One stroke. Most people still overdo it.'],
      ['An exclamation mark is a full stop that lost its nerve.', 'Fitch uses three.', 'I sell him the paint. I do not sleep well.'],
      ['Yellow on black reads from sixty metres. Grey on grey reads from never. Guess who asked for it.', 'Amalgam.', 'Seven letters. All of them grey.'],
      ['People want the word FAMOUS on things. Nothing famous has it.', 'What should they write?', 'Soup. If there is soup. Truth is short.'],
    ],
    friend: [
      'I have paint for one more really good name. One tin. Red. I have turned down eleven worlds and a duke.',
      'I misspelled a sign once. Forty letters high. Nobody told me. I walk the long way round so as not to see it.',
      'My name was longer. I cut it. The rest is in a drawer. I take it out on holidays and find it unnecessary.',
    ],
    close: 'The red tin. I opened it yesterday. Only to look. I had your name in my head. That is all I will say. It is already too long.',
    pals: {
      odile: 'Odile lights what I paint. Without her I am a man with a brush in the dark. She never mentions it.',
      wren: 'Wren labels her drawers with drawings of what is not in them. I offered to help. She gave me a drawer.',
    },
    grey: [
      'Collectors have numbers. Numbers are what you use when you do not want to write a name.',
      'They hang a hood over my letters. My letters go on underneath. Take the hood off and look. Still there.',
    ],
    gift: {
      ask: 'What is it. No, do not describe it. Show.',
      liked: 'Good. Very good. I would say more, but it would get worse.',
      plain: 'Thanks. Six letters, and I mean each of them.',
      none: 'Nothing. Seven letters for it, which has always annoyed me.',
    },
    given: 'Fine. Four letters. A contract.',
    done: '{name}. "{what}". Done. I would not change a letter.',
    recall: {
      'folk:gus-sign': '{name}. The sign you put up. I have read it again in my head. Still nothing to cut.',
      'folk:gus-world': '{name}. That world of yours. I practise the name on scrap wood. The first letter is sitting well.',
      gift: '{name}. The {what} is on the shelf. No label. Everybody sees what it is.',
      brought: '{name}. You brought me the {what} and said almost nothing. Perfect delivery.',
    },
    take: {
      'folk:juno-bouquet': 'Flowers. Seven letters too many. Put them in the red jar. The good one.',
      'folk:fitch-round': 'The paper. Eleven exclamation marks on page one. I will need my small brush.',
      other: 'For me. Five letters. I accept.',
    },
    bye: ['Bye. Three letters. Excellent.', 'Go. Even better.'],
  },

  wren: {
    first: [
      'Careful. Not you. The thing at your foot. It is only curious. I am Wren. I fix. Things.',
      'Shh, not you. The spring. There. Oh. A person. Wren Tully. I fix. Mostly.',
      'You are not from the. No. Hello. Wren. Mechanic. Do not step on the small one.',
    ],
    greet: [
      'Pass me the. Never mind. Got it. Hello.',
      'Hello. I have a small. Hammer. Ida Arkwright made it for me. She said the big one shouts at the machines. It does. It did.',
      '{name}. Good. You have thumbs. Hold here.',
      '{name}! The machines knew. They all turned to the. See? To you.',
      '{name}. Long time. The small one waited by the door. I did not tell it to. I may have, too.',
    ],
    talk: [
      ['Hold this. No. That. Good hands.', 'What am I holding?', 'No idea. It stopped shaking, though. You can. Yes. Let go.'],
      ['It ticked. Now it does not. I took nothing out. Machines have moods, and mine have.', 'Maybe it wants attention.', 'Do not say that so. Ha. It ticked. You heard that.'],
      ['Left over screw. There is always one. I keep them in a. In several jars.', 'What are they for?', 'For the machine that was missing one. Some day it all. Fits.'],
      ['Tam\'s fan sings now. I only wanted it to turn. I like it better than what I.', 'Than what you meant?', 'That. Yes. You finish well. Do you solder?'],
      ['Oil on the sleeve, oil on the. Is there some on my face?', 'A little. Left.', 'Other left? No, leave it. It is where I keep it.'],
      ['Drop a gear and listen. It rolls to where it wants to. I sweep there last.', 'You think it wants to?', 'I think it rolls. I hope it. Hand me the brush.'],
    ],
    friend: [
      'I want to build one that wants something. By itself. The small ones follow people, and I cannot find the wire that does it.',
      'I took my first machine apart to see why it was sad. It was not. I was. It worked again. Took me longer.',
      'I talk to them because they never say hurry up. You do not, either. I noticed. I notice about once a.',
    ],
    close: 'The small one with the dent sleeps when you are here. It has no switch for that. I looked. I think it means. You know what it means.',
    pals: {
      tam: 'Tam pays me in noodles and talks to my. He talks to all my machines. By name. He gave them the names.',
      gus: 'Gus writes signs. I have no words left over. He said that is the best sign he ever. Something. It was kind.',
    },
    grey: [
      'Amalgam meters. Lovely brass. Fine thread, left turn. Wait for the needle, then. Clack.',
      'They build things that only take. A machine should give back at least a. Light. A noise. Something.',
    ],
    gift: {
      ask: 'Is that for the bench or for. For me? Oh. Put it. Anywhere. Here.',
      liked: 'Oh. Oh, that is a good one. Look at the. No, look! Nobody touch it. I need the small light. Thank you.',
      plain: 'Thanks. I do not know what it does. Best kind. Goes on the shelf with the. The good shelf.',
      none: 'No parts? Fine. Stay anyway. You can be the. The third hand.',
    },
    given: 'Good. Take the. No, you have everything. Go.',
    done: '{name}. "{what}". It holds. I pulled on it, in my head. It holds.',
    recall: {
      'folk:wren-wire': '{name}. Does it still click, what you wired? Do not oil it too much. It needs a little to. Say.',
      'folk:wren-bolts': '{name}. Three bolts off, and the doors breathe. I heard one. Hinges sound different when they are. Free.',
      gift: '{name}. The {what}. Took it apart, put it together. Nothing left over. That never.',
      brought: '{name}. You carried the {what} level. Not one shake. You could work here.',
    },
    take: {
      'folk:juno-bouquet': 'Flowers. No moving parts. What do I do with. Oh, they turn to the lamp. How do they do that.',
      'folk:fitch-round': 'Paper. Good for wiping the. I will read it first. Promise. Then the oil.',
      other: 'Delivery. On two legs. No squeak. Whoever built you did. Well.',
    },
    bye: ['Go. Mind the. Yes. That one. Bye.', 'See you. Bring the hands.'],
  },
};

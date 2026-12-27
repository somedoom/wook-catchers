// A shuffled deck belongs to one simulation, including its recorded brush
// seed. A new school covers the full range before repeating a variety.
export function makeVarietyDeck(varieties){
  let deck=[],last;
  return {
    choose(random){
      if(!deck.length){
        deck=varieties.slice();
        for(let i=deck.length-1;i>0;i--){
          const j=Math.floor(random()*(i+1));
          [deck[i],deck[j]]=[deck[j],deck[i]];
        }
        if(deck.at(-1)===last)deck.unshift(deck.pop());
      }
      last=deck.pop();
      return last;
    },
    checkpoint(){return {deck:deck.map(coat=>varieties.indexOf(coat)),last:last?varieties.indexOf(last):255};},
    reset(){deck=[];last=null;}
  };
}

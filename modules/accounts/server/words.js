// The word lists of the text filter, turned by thirteen letters so that nobody who opens this file has to read them.
// A star means "also inside longer words"; without it only the word itself counts, with common endings.

const plain = text => text.replace(/[a-z]/g, c => String.fromCharCode((c.charCodeAt(0) - 84) % 26 + 97)).split(',');

/** Hate and calls to hurt oneself: such a text is not sent at all. */
export const REFUSED = plain(
  '*avttre,*avttn,*snttbg,xvxr,puvaxl,puvaxf,fcvpf,*jrgonpx,tbbx,*genaavr,*genaal,*enturnq,*gbjryurnq,cnxv,xlf,xnanxr,*fpujhpugry,artre,voar,voaryre,znevpba,*sebpvb');

/** The same for several words in a row. */
export const REFUSED_PHRASES = plain(
  'xvyy lbhefrys,xvyy hefrys,xvyy lbhe frys,tb unat lbhefrys,urvy uvgyre,fvrt urvy,juvgr cbjre,tnf gur wrjf,encr lbh,encr ure,encr uvz');

/** Swearing: sent with stars. Not allowed in names. */
export const MASKED = plain(
  '*shpx,*fuvg,*phag,*ovgpu,*nffubyr,*nefrubyr,*onfgneq,*jnaxre,*qvpxurnq,*ergneq,snt,sntf,juber,fyhg,*nefpuybpu,*uherafbua,*sbgmr,*jvpufre,*fpurvff,*bebfch,*fvxgve,nzx,lneenx,chgn,chgb,*zvreqn,*craqrwb,*tvyvcbyynf,chgnva,*pbaaneq,*fnybcr,*pnmmb,*fgebamb,*inssnaphyb,*xhejn');

/** Harmless words that contain one of the above. */
export const HARMLESS = plain(
  'favttre,zngfhfuvg,lbfuvg,avttneq,fuvvgnxr,fuvgnxr,zvfuvg,fphagubecr,ergneqnag,ergneqngvba');

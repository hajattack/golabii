'use strict';
// Short on-screen copy, a direct source link, and context for the source notes.
const notes=(()=>{
 const iranica='https://www.iranicaonline.org/articles/willow/bid-ii-the-tree/';
 const water='https://journals.sagepub.com/doi/10.1177/2156587217714145';
 const items=[
 {name:'Rose',fa:'گل محمدی',note:'Studies used toner, rose tea, extracts and scent. None tested Golabii.',rows:[
  ['Hydration','Up 22% in 28 days with a rosewater toner blend.','https://dergipark.org.tr/tr/pub/jicm/article/1833345','Twenty adults used a toner containing rosewater, hyaluronic acid, niacinamide and ceramides. Skin hydration rose about 22% from the start. The study cannot isolate the contribution of rosewater.'],
  ['Desire','More desire during menopause with rose extract.',39580876,'A trial of rose extract capsules in menopausal women assessed sexual function.'],
  ['Sleep','Better sleep ratings with the scent of rose.',34508987,'A review combined trials of rose aromatherapy in adults. Results varied between studies.'],
  ['Calm','Less anxiety during menopause with rose capsules.',40628163,'Anxiety scores fell more with rose extract capsules than with placebo over eight weeks.'],
  ['Period pain','Teens who drank rose tea reported milder cramps.',16154059,'A study of 130 teenagers in Taiwan compared rose tea with a control group. Results on menstrual pain vary across studies and preparations.'],
  ['Bloating','Less bloating and fatigue during the cycle.',34485569,'A review of rose preparations found improvements in bloating and fatigue. Overall results for menstrual pain were inconclusive.']
 ]},
 {name:'Chicory',fa:'کاسنی',note:'These studies used root fiber or a skin cream. None tested Golabii.',rows:[
  ['Skin texture','Skin evenness scores rose 20% with chicory cream.','https://onlinelibrary.wiley.com/doi/10.1111/ics.70063','In a trial of 56 women, dermatologist ratings of skin evenness improved by 19.7% after 28 days of a cream with 3% chicory extract.'],
  ['Gut health','Beneficial gut bacteria grew with daily chicory fiber.',27680592,'The proportion of bifidobacteria rose after four weeks of inulin. Participants did not report a corresponding improvement in digestive symptoms.'],
  ['Regularity','With constipation, one extra bowel movement a week.',27492975,'Median frequency was four times per week with chicory inulin and three with placebo.'],
  ['Fullness','Women felt fuller before lunch with added fiber.',28747861,'Female college students took an inulin-type fiber blend in the morning. This tests the fiber, which is distinct from flower water.'],
  ['Blood sugar','Smaller spikes when fiber replaced some sugar.',28255654,'Two trials compared foods containing added inulin or oligofructose with higher-sugar versions.'],
  ['Calcium','Teens absorbed more calcium with a daily fiber blend.',16087995,'Adolescents took a blend of short- and long-chain inulin-type fructans. Researchers measured calcium absorption and bone mineral gain.']
 ]},
 {name:'Saffron',fa:'زعفران',note:'These studies used saffron supplements. None tested Golabii.',rows:[
  ['Mood','Mood lifted for 49% of women vs. 26% on placebo.',42389708,'Women aged 50 to 70 with low mood and poor sleep took an extract for 12 weeks. Depression scores improved by at least seven points in 48.8% versus 25.6% of participants.'],
  ['Rest','Poor sleepers rated their rest better in four weeks.',32056539,'Adults with poor sleep took saffron extract or placebo for 28 days and rated their sleep quality.'],
  ['PMS','Milder symptoms over two menstrual cycles.',18271889,'A placebo-controlled trial of saffron capsules measured the severity of premenstrual symptoms.'],
  ['Arousal','Easier arousal for women taking fluoxetine.',23280545,'The trial was specific to women with sexual side effects while taking fluoxetine.'],
  ['Snacking','Women snacked less often with saffron extract.',20579522,'In an eight-week study, mildly overweight women reported snacking less often than women taking a placebo.'],
  ['Calm','In perimenopause, anxiety scores fell 33% in 12 weeks.',34463070,'This change is relative to the saffron group’s own starting scores. It is not a 33% advantage over placebo.']
 ]},
 {name:'Willow',fa:'بیدمشک',tradition:true,note:'Persian traditions. Health benefits of the flower water remain unproven.',rows:[
  ['Aroma','Bidmeshk means “musk willow” in Persian.',iranica,'Encyclopaedia Iranica describes the Persian names for Salix aegyptiaca and its fragrant catkins.'],
  ['Flower water','The soft, silvery blooms give the water its scent.',water,'A survey of Persian aromatic waters identifies catkins as the part used in aragh-e bidmeshk.'],
  ['Sharbat','A splash perfumes a chilled glass of sweetened water.',iranica,'Encyclopaedia Iranica records the use of bidmeshk distillate in a sweetened drink.'],
  ['Sweets','It perfumes Urmia’s sugar-coated sweets, noghl.','https://urmiatabligh.ir/نقل-بیدمشک-ارومیه/','A local account in Persian describes the use of bidmeshk water in Urmia’s confectionery.'],
  ['After dinner','Traditionally sipped after a meal to unwind.',water,'This survey reports traditional uses and timing. It did not test effects in a clinical trial.'],
  ['Blending','Paired with basil and lemon balm in shadab.',water,'The survey describes a mixed aromatic water called Aragh-e-Shadab that includes these herbs and musk willow.']
 ]}
 ];
 for (const item of items) for (const line of item.rows)
  if (typeof line[2]==='number') line[2]='https://pubmed.ncbi.nlm.nih.gov/'+line[2]+'/';
 return items;
})();
if(typeof module!=='undefined'&&module.exports)module.exports=notes;

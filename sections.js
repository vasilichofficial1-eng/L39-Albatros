// Координата верхней границы в пунктах PDF от верха печатной страницы.
// Отдельные концы глав исключают задания, соседние темы и номера страниц.
// В диапазоне a:b включены оба подраздела. Знак + объединяет разные фрагменты.
const cuts=[
 ['general',3,76],
 ['layout',4,97],
 ['wing',4,242],
 ['fuselage',5,450],
 ['tail',6,209],
 ['aero',7,98],
 ['cy',7,159],
 ['cx',7,439],
 ['polar',8,244],
 ['quality',9,255],
 ['-',10,38],
 ['mech',10,71],
 ['-',12,38],
 ['formula',12,338],
 ['-',13,38],
 ['zhuk',13,91],
 ['speeds',14,168],
 ['envelope',15,345],
 ['climb',17,176],
 ['rate',17,209],
 ['steep',18,538],
 ['glide',19,359],
 ['-',20,423],
 ['stable',23,91],
 ['speed',24,505],
 ['handling',26,281],
 ['curve',28,289],
 ['cg',29,318],
 ['yaw',30,223],
 ['roll',31,85],
 ['slip',31,410],
 ['lateral',33,90],
 ['-',34,35],
 ['takeoff',39,62],
 ['lift',40,231],
 ['accel',41,265],
 ['run',42,366],
 ['landing',44,43],
 ['touch',44,239],
 ['brake',44,533],
 ['length',45,274],
 ['abort',46,142],
 ['around',46,471],
 ['cross',47,468],
 ['circuit',50,342],
 ['up',51,458],
 ['first',52,300],
 ['between',53,243],
 ['second',54,43],
 ['final',56,69],
 ['mistakes',57,139],
 ['-',60,36],
 ['diagram',60,36],
 ['-',61,38],
 ['engine',64,67],
 ['approach',65,215],
 ['flaps',67,523],
 ['-',70,408],
 ['load',70,409],
 ['turn',73,184],
 ['modes',74,341],
 ['bank',76,330],
 ['errors',77,128],
 ['spiral',78,137],
 ['-',81,38],
 ['dive',81,78],
 ['hill',83,515],
 ['combat',86,345],
 ['loop',88,343],
 ['half',92,393],
 ['over',94,511],
 ['-',96,429],
 ['stall',100,415],
 ['pull',102,192],
 ['spin',103,104],
 ['recover',105,116],
 ['-',106,246],
 ['range',106,285],
 ['hour',107,43],
 ['km',109,43],
 ['wind',111,352],
 ['-',112,38],
 ['gust',112,57],
 ['-',114,38],
];
const groups={
 'exam':'general layout:tail aero:quality mech zhuk speeds envelope climb:glide stable:curve cg yaw:lateral takeoff:run landing:length cross takeoff:run+circuit up:second+diagram final:mistakes around engine:approach flaps load turn:errors envelope+rate dive hill spiral combat over loop:half stall pull spin recover range:wind gust',
 'example':'wing polar:quality mech formula zhuk speeds envelope rate steep glide glide stable speed handling:curve cg slip lift accel:run run landing:length length abort cross first:second second:final+diagram engine approach flaps load load turn modes bank:errors spiral spiral dive hill combat loop loop half half over stall range:hour km wind gust gust',
 'extra':'general general layout:tail speeds+rate:steep+stall+hour:km modes general+cg handling:curve lift+touch+circuit:up+final up+second:final+approach up first:second circuit+final cross flaps around stable+cg mech spin formula+envelope cg+recover tail+handling spin:recover bank mech+speeds turn stall glide glide dive brake:length mech+takeoff:lift load',
 'task':'hour takeoff:run glide turn formula+envelope km touch:length curve turn steep quality+speeds roll:lateral stall turn brake:length turn+stall lift load+stall formula+envelope',
 'problem1':'wing cy:quality mech',
 'self1':'formula+envelope formula+envelope formula+envelope',
 'problem2':'quality+speeds mech+speeds quality+speeds envelope rate steep steep speeds+stall envelope glide glide speeds rate envelope steep+lift mech glide glide',
 'self2':'speeds+stall speeds rate steep rate glide glide+engine',
 'problem3':'stable+cg stable stable+takeoff stable:speed speed speed:handling cg cg yaw:roll',
 'self3':'curve slip slip lateral',
 'problem4':'lift:run lift:run lift:run accel:run cross stable+takeoff touch:length brake:length second+diagram takeoff:run takeoff:run second+modes second+diagram second+stall second+stall handling second:final touch:length',
 'self4':'accel:run between:second+diagram+turn second+diagram mech+touch:length+flaps',
 'problem6':'load:turn dive hill turn+spiral',
 'self6':'load:turn dive dive dive hill spiral spiral',
 'one-calc':'formula formula formula envelope speeds speeds+stall quality+speeds glide curve slip slip lateral',
 'one-q':'wing envelope envelope+load mech cy:quality wing mech envelope+speed formula+envelope zhuk zhuk:steep glide glide glide stable:speed+yaw:roll speed handling yaw:roll stable+yaw curve+slip:lateral curve zhuk+climb:glide',
 'one-know':'stable+cg speeds+steep+stall rate general',
 'two-calc':'turn turn turn speeds+stall stall load+stall lift touch accel:run brake:length',
 'two-q':'takeoff:length mech+takeoff:lift flaps turn+spiral lift+touch brake:length slip+bank+spiral glide turn+spiral formula+envelope',
 'two-know':'mistakes speeds+rate:steep+stall load cross cross around accel:run+brake:length circuit:final+diagram climb:steep+turn:spiral engine:approach flaps',
 'text':'polar:quality cross up between second second gust',
};
const index=new Map(cuts.map(([name],i)=>[name,i]));
export function fragments(spec){
 const result=[];
 for(const span of spec.split('+')){
  const [a,b=a]=span.split(':');
  const start=index.get(a),end=index.get(b);
  if(start==null||end==null||end<start||cuts.slice(start,end+1).some(([k])=>k==='-'))throw Error('Граница раздела '+span);
  const [,first,y]=cuts[start], [,last,z]=cuts[end+1];
  for(let n=first;n<=last;n++){
   const top=n===first?y:36,bottom=n===last?z:563;
   if(bottom-top<12)continue;
   const prev=result.at(-1);
   if(prev?.n===n&&prev.bottom===top)prev.bottom=bottom;
   else result.push({n,top,bottom});
  }
 }
 return result;
}
export function questionSections(id){
 const [,group,i]=/^pop-(.+)-(\d+)$/.exec(id);
 return fragments(groups[group].split(' ')[Number(i)-1]);
}
export const zhukAnswer='Кривые Жуковского показывают на одном графике зависимость располагаемой тяги двигателя и лобового сопротивления от скорости при заданных высоте, массе и конфигурации. В установившемся горизонтальном полёте потребная тяга равна сопротивлению. Вертикальный промежуток между кривыми даёт избыток тяги ΔP = Pр − X. При равенстве тяги и сопротивления ΔP = 0.\nМинимальное сопротивление Xмин = mg / Kмакс достигается при максимальном качестве. С высотой располагаемая тяга уменьшается. В модели конспекта кривая сопротивления в приборных скоростях остаётся на месте, а в истинных смещается вправо. Отклонение закрылков меняет поляру и обычно увеличивает сопротивление при той же скорости.';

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

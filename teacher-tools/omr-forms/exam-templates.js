/* Starting layouts only. Saved documents contain ordinary, editable elements. */
var OMRExamTemplates = (function (M) {
  'use strict';
  var presets = [
    {id:'exam-4-20', title:'小テスト 解答用紙', size:'B5', type:'digits-1', count:4,
      questions:20, columns:2, choiceGap:10, columnGap:30, rowGap:10},
    {id:'exam-4-50', title:'英字選択 解答用紙', size:'B5', type:'upper', count:4,
      questions:50, columns:2, choiceGap:10, columnGap:30, rowGap:3.2},
    {id:'exam-5-50', title:'定期考査 解答用紙', size:'A4', type:'digits-1', count:5,
      questions:50, columns:2, choiceGap:10, columnGap:30, rowGap:4.5},
    {id:'exam-5-100', title:'総合試験 解答用紙', size:'A4', type:'digits-1', count:5,
      questions:100, columns:4, choiceGap:3.7, columnGap:8, rowGap:4.5},
    {id:'exam-10-50', title:'数字選択 解答用紙', size:'A4', type:'digits-0', count:10,
      questions:50, columns:2, choiceGap:4.5, columnGap:15, rowGap:4.5},
    {id:'exam-10-100', title:'模擬試験 解答用紙', size:'A4', landscape:true, type:'digits-0', count:10,
      questions:100, columns:4, choiceGap:2.4, columnGap:7, rowGap:1.5},
    {id:'exam-mixed', title:'選択・記述 解答用紙', size:'A4', type:'upper', count:5,
      questions:20, columns:2, choiceGap:10, columnGap:30, rowGap:7, written:2},
    {id:'exam-19-60', title:'情報 解答用紙', size:'B4', landscape:true, type:'digits-upper', count:16,
      symbols:['plus','minus','plus-minus'], questions:60, columns:3, choiceGap:2.2, columnGap:8, rowGap:5.3}
  ];

  function find(id) { return presets.find(function (p) { return p.id===id; }); }
  function name(p) {
    return (p.count+(p.symbols||[]).length)+'択 × '+p.questions+'問'+(p.written?' ＋ 記述'+p.written+'問':'');
  }
  function choices(p) { return M.markChoices(p.type,p.count,p.symbols||[]); }
  function description(p) {
    var labels=choices(p).map(function (o) { return o.label; });
    var range=p.type==='digits-upper'?'0〜9、A〜F、'+labels.slice(p.count).join(' '):labels[0]+'〜'+labels[p.count-1];
    return p.size+(p.landscape?'横':'縦')+' ・ '+p.columns+'列 ・ '+range;
  }

  // Start from a fresh generic sheet so identifiers and the common header follow
  // the same rules as "汎用". Never run this on a restored or issued document.
  function populate(d,p) {
    d.title=p.title;
    d.paper.size=p.size;
    d.paper.orientation=p.landscape?'landscape':'portrait';
    d.pages[0].elements=[];
    var page=M.profile(d), grid=M.add(d,0,'mark-grid');
    grid.label='解答欄（各問1つ）';
    grid.border=true;
    Object.assign(grid.mark_grid,{
      choice_source:{type:p.type,count:p.count,symbols:(p.symbols||[]).slice()},
      options:choices(p), columns:p.columns, column_gap_mm:p.columnGap,
      choice_gap_mm:p.choiceGap, row_gap_mm:p.rowGap
    });
    M.setMarkQuestionCount(d,grid,p.questions);
    // Align the frame to the header. Centre the columns without scaling marks.
    grid.width=page.w-32;
    var inset=M.padding(grid).left+Math.floor((grid.width-M.markGridMinSize(grid)[0])*5+1e-6)/10;
    grid.padding={top:2,right:inset,bottom:3,left:inset};
    grid.height=Math.ceil(M.markGridMinSize(grid)[1]*10-1e-6)/10;
    for(var i=0;i<(p.written||0);i++){
      var answer=M.add(d,0,'free');
      Object.assign(answer,{label:'記述 '+(i+1),lines:5,x:grid.x,width:grid.width,height:49,
        y:grid.y+grid.height+5+i*54});
    }
    M.validate(d);
  }
  return {presets:presets,find:find,name:name,description:description,populate:populate};
})(OMRDesigner);

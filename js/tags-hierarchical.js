// christopher pietsch
// cpietsch@gmail.com
// 2015-2018


function TagsHierarchical() {
  var margin = {top: 10, right: 20, bottom: 20, left: 10},
      width = window.innerWidth - margin.left - margin.right,
      height = 250 - margin.top - margin.bottom;

  var container;
  var keywordsScale = d3.scale.linear();
  var keywordsOpacityScale = d3.scale.linear();
  var keywords = [];
  var wordBackground;
  var keywordsNestGlobal;
  var sortKeywords = "alphabetical";
  var levelIndent = 20;

  // var filterWords = ["Potsdam"];
  var filterWords = [];
  var data, filteredData;
  var activeWord;

  var highlightKeywords = {};
  var highlightScaleFactor = 1.6;
  var headerScaleFactor = 1.4; // Oberkategorien (Personen, Orte, Historischer Kontext) — hier anpassen
  var categoryLabels = {};
  // Hide rare sub-tags per category, e.g. { "People": 3 } (config.minKeywordCount)
  var minKeywordCount = {};
  var globalKeywordCount = {};

  function hiddenByMinCount(key){
    if (key.indexOf(":") === -1) return false;
    var min = minKeywordCount[key.split(":")[0]];
    return min !== undefined && (globalKeywordCount[key] || 0) < min;
  }

  function highlightTier(d){
    return highlightKeywords[d.key];
  }

  function isImportant(d){
    return highlightTier(d) !== undefined;
  }

  function isTier(tier){
    return function(d){ return highlightTier(d) === tier; };
  }

  function effectiveScale(d){
    var base = keywordsScale(d.values.length);
    return d.key.indexOf(":") === -1 ? base * headerScaleFactor : base;
  }

  var x = d3.scale.ordinal()
    .rangeBands([0, width]);

  var sliceScale = d3.scale.linear().domain([1200,5000]).range([50, 200])

  var lock = false;
  var state = { init: false, search: '' };
  var tooltip = null;

  function tags(){ }

  tags.state = state

  tags.init = function(_data, config) {
    data = _data;

    // Each photo lists a category ("People") once per person; dedupe so
    // category counts are photo counts, not name counts
    data.forEach(function(d) {
      d.keywords = d.keywords.filter(function(k, i, arr) { return arr.indexOf(k) === i; });
    });

    // Count photos per keyword across the whole collection (not just the current filter)
    data.forEach(function(d) {
      d.keywords.forEach(function(k) {
        globalKeywordCount[k] = (globalKeywordCount[k] || 0) + 1;
      });
    });

    console.log("tags init", data, config)

    // data.forEach(function(d) {
    //   d.keywordsOriginal = ""+d.keywords;
    //   d.keywords = d.keywords
    //     .map(function(d) {
    //       if(d.indexOf(":") === -1) return d
    //       else {
    //         var split = d.split(":")
    //         return split.map(function(d,i) { 
    //           return split.slice(0,i+1).join(":")
    //         })
    //       }
    //     })
    // });

    console.log("tags init", data)

    tooltip = d3.select("body").append("div")
      .classed("tagcloud-tooltip", true)
      .style("position", "fixed")
      .style("pointer-events", "none")
      .style("display", "none")
      .style("background", "rgba(41,91,113,0.92)")
      .style("color", "#fff")
      .style("font-size", "13px")
      .style("padding", "4px 10px")
      .style("border-radius", "4px")
      .style("white-space", "nowrap")
      .style("z-index", "9999");

    container = d3.select(".page").append("div")
      .style("width", width + margin.left + margin.right)
      .style("height", height + margin.top + margin.bottom)
      .classed("tagcloud", true)
      .style("color", config.style.fontColor)
      .append("div")
      //.attr("transform", "translate("+ margin.left +","+ margin.top +")")
      
    if (config.sortKeywords != undefined) {
      sortKeywords = config.sortKeywords;
    }

    if (config.highlightKeywords != undefined) {
      highlightKeywords = config.highlightKeywords;
    }

    if (config.categoryLabels != undefined) {
      categoryLabels = config.categoryLabels;
    }

    if (config.minKeywordCount != undefined) {
      minKeywordCount = config.minKeywordCount;
    }

    tags.update();
  }

  tags.resize = function(){
    if(!state.init) return;
    
    width = window.innerWidth - margin.left - margin.right,
    height = 250 - margin.top - margin.bottom;

    container
      .style("width", width + margin.left + margin.right)
      .style("height", height + margin.top + margin.bottom)

    x.rangeBands([0, width]);

    tags.update();
  }

  // Kategorien, in denen ein Foto nur einen Wert hat (ein Ort, ein Kontext):
  // mehrere Auswahlen darin werden mit ODER verknüpft, sonst bliebe nach der
  // ersten Auswahl nichts mehr übrig. People bleibt UND (Fotos mit allen gewählten Personen).
  var orCategories = ["Places", "Context"];

  function categoryOf(word) {
    var i = word.indexOf(":");
    return i === -1 ? null : word.slice(0, i);
  }

  // prüft ein Foto gegen die Filter; exceptCat: diese ODER-Kategorie ignorieren
  function matchesFilter(d, words, exceptCat) {
    var orGroups = {};
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      var cat = categoryOf(w);
      if (cat && orCategories.indexOf(cat) > -1) {
        if (cat === exceptCat) continue;
        (orGroups[cat] = orGroups[cat] || []).push(w);
      } else if (d.keywords.indexOf(w) === -1) {
        return false;
      }
    }
    for (var c in orGroups) {
      if (!orGroups[c].some(function (w) { return d.keywords.indexOf(w) > -1; })) return false;
    }
    return true;
  }

  tags.filter = function(filterWords,highlight){
    data.forEach(function(d) {
      var search = state.search !== "" ? d.search.indexOf(state.search) > -1 : true
      var ok = matchesFilter(d, filterWords) && search;
      if(highlight) d.highlight = ok;
      else d.active = ok;
    });

    // var anzahl = data.filter(function(d){ return d.active; }).length;
    // c("anzahl", anzahl)

    if(!highlight){
      console.log("filter", filterWords)
    }
    
  }

  tags.update = function() {

    tags.filter(filterWords);

    var keywords = [];
    // var topographisch = [];
    data.forEach(function(d) {
      var search = state.search !== "" ? d.search.indexOf(state.search) > -1 : true
      d.keywords.forEach(function(keyword) {
        // Werte einer ODER-Kategorie bleiben sichtbar (Zählung ohne deren eigene Auswahl),
        // damit man weitere Orte/Kontexte dazuwählen kann
        var cat = categoryOf(keyword);
        var visible = cat && orCategories.indexOf(cat) > -1
          ? search && matchesFilter(d, filterWords, cat)
          : d.active;
        if (visible) keywords.push({ keyword: keyword, data: d });
      })
    });

    var filterWordsReverse = filterWords.map(d => d).reverse()

  keywordsNestGlobal =  d3.nest()
      .key(function(d) { return d.keyword; })
      .rollup(function(d){
        return d.map(function(d){ return d.data; });
      })
      .entries(keywords)
      .sort(function(a,b){
        return b.values.length - a.values.length;
      })
      .filter(d => {
        if(filterWords.length === 0){ return d.key.indexOf(":") === -1 }
        else {
          if(filterWords.map(f => d.key === f).length == filterWords.length) return true
          else if(d.key.indexOf(":") === -1) return true 
          else return false
        }
      })
      .map(d => {

        var out = d.key
        filterWordsReverse.forEach(f => {
          if(f != out) out = out.replace(f + ":", "")
        })
        d.display = categoryLabels[out] !== undefined ? categoryLabels[out] : out
        // console.log(filterWordsReverse, d.key, out)

        return d
      })
      .filter(d => d.display.indexOf(":") == -1 || filterWords.length == 0)
      .filter(d => !hiddenByMinCount(d.key))

  console.log("filterWordsReverse", filterWordsReverse, keywordsNestGlobal)

  var sliceNum = parseInt(sliceScale(width));

  // c("num",sliceNum)

   var keywordsNest = keywordsNestGlobal
      .slice(0,sliceNum);

    if (sortKeywords == "alphabetical") {
      var catOrder = ["Context", "People", "Places"];
      keywordsNest = keywordsNest.sort(function(a, b) {
        function catRank(key) {
          for (var i = 0; i < catOrder.length; i++) {
            if (key === catOrder[i] || key.indexOf(catOrder[i] + ":") === 0) return i;
          }
          return catOrder.length;
        }
        // 1. Kategorie-Reihenfolge: Context → People → Places
        var catA = catRank(a.key), catB = catRank(b.key);
        if (catA !== catB) return catA - catB;
        // 2. Oberkategorie-Header immer vor den Unter-Tags
        var hA = a.key.indexOf(":") === -1 ? 0 : 1;
        var hB = b.key.indexOf(":") === -1 ? 0 : 1;
        if (hA !== hB) return hA - hB;
        // 2b. "unknown" always last within its category
        var uA = /:unknown$/i.test(a.key) ? 1 : 0, uB = /:unknown$/i.test(b.key) ? 1 : 0;
        if (uA !== uB) return uA - uB;
        // 3. Markierte Personen/Orte zuerst
        var iA = isImportant(a) ? 0 : 1, iB = isImportant(b) ? 0 : 1;
        if (iA !== iB) return iA - iB;
        // 4. Dann nach Häufigkeit absteigend
        return b.values.length - a.values.length;
      });
    } else if (sortKeywords == "alfabetical-reverse") {
      keywordsNest = keywordsNest.sort(function(a,b){
        return d3.descending(a.key, b.key);
      });
    } else if (sortKeywords == "count") {
      keywordsNest = keywordsNest.sort(function(a,b){
        return d3.descending(a.values.length, b.values.length);
      });
    } else if (sortKeywords == "count-reverse") {
      keywordsNest = keywordsNest.sort(function(a,b){
        return d3.ascending(a.values.length, b.values.length);
      });
    } else if (Array.isArray(sortKeywords)) {
      // compare keywords as lower case in case of mismatch
      sortKeywords = sortKeywords.map(function (d) {
			  return d.toLowerCase();
      });
      keywordsNest = keywordsNest.sort(function(a,b){
        var indexA = sortKeywords.indexOf(a.key.toLowerCase());
        var indexB = sortKeywords.indexOf(b.key.toLowerCase());
        if (indexA === -1) return 1;
        if (indexB === -1) return -1;
        return indexA - indexB;
      });
    }

    // c("keywordsNest", keywordsNest);

    var keywordsExtent = d3.extent(keywordsNest, function (d) {
      return d.values.length;
    });


    keywordsScale
      .domain(keywordsExtent)
      .range([11,11]);

    keywordsOpacityScale
      .domain(keywordsExtent)
      .range([0.2,1]);

    layout(keywordsNest);
    tags.draw(keywordsNest);
   
  }

  function layout(data){
    var p = 1.8;
    var p2 = 1;
    var x0 = 0;

    data.forEach(function(d){
      d.x = x0 + effectiveScale(d)*p +p2;
      x0 += effectiveScale(d)*p;
    })
  };

  function getTranslateForList(data){
    var w = _.last(data).x + 100;
    return width/2 - w/2;
  }

  tags.draw = function(words) {
    console.log("draw", words);

    var select = container
      .selectAll(".tag")
        .data(words, function(d){ return d.key; }) // unique key: "unknown" exists in several categories

    select
      .classed("active", function(d){ return filterWords.indexOf(d.key) > -1; })
      .classed("tag-important-dark", isTier("dark"))
      .classed("tag-important-mid", isTier("mid"))
      .classed("tag-important-light", isTier("light"))
      .classed("tag-important-place", isTier("place"))
      .classed("tag-category-people", function(d){ return d.key.indexOf("People:") === 0; })
      .classed("tag-category-places", function(d){ return d.key.indexOf("Places:") === 0; })
      .classed("tag-category-context", function(d){ return d.key.indexOf("Context:") === 0; })
      // .transition()
      // .duration(1000)
      .style("transform", function(d,i){
        var level = (d.key.match(/:/g) || []).length;
        var indent = level * levelIndent * 0.707; // cos(45°) ≈ 0.707
        return "translate(" + (d.x + indent) + "px," + indent + "px) rotate(45deg)";
      })
      .style("font-size", function(d) { return effectiveScale(d) + "px"; })
      .style("opacity", 1)
      // .filter(function(d){ return filterWords.indexOf(d.key) > -1; })
      //   .style("color", config.style.fontColorActive)
      //   .style("background", config.style.fontBackground)
        // .selectAll(".close div")
        //   .style("background-color", config.style.fontColorActive)
      //.text(function(d) { return d.key; })

    // select.select("div")
    //   .text(function(d) { return d.key; })
      // .style("opacity", function(d){ return keywordsOpacityScale(d.values.length); })

    var e = select.enter().append("div")
        .classed("tag", true)
        .on("mouseenter", tags.mouseenter)
        .on("mouseleave", tags.mouseleave)
        .on("mousemove", tags.mousemove)
        .on("click", tags.mouseclick)
        .style("transform", function(d,i){ 
          var level = (d.key.match(/:/g) || []).length;
          var indent = level * levelIndent * 0.707; // cos(45°) ≈ 0.707
          return "translate(" + (d.x + indent) + "px," + indent + "px) rotate(45deg)"; 
        })
        .style("font-size", function(d) { return effectiveScale(d) + "px"; })
        .style("opacity", 0)
        .classed("active", function(d){ return filterWords.indexOf(d.key) > -1; })
        .classed("tag-important-dark", isTier("dark"))
        .classed("tag-important-mid", isTier("mid"))
        .classed("tag-important-light", isTier("light"))
        .classed("tag-important-place", isTier("place"))
        .classed("tag-category-people", function(d){ return d.key === "People" || d.key.indexOf("People:") === 0; })
        .classed("tag-category-places", function(d){ return d.key === "Places" || d.key.indexOf("Places:") === 0; })
        .classed("tag-category-context", function(d){ return d.key === "Context" || d.key.indexOf("Context:") === 0; })

    e.append("span")
        .text(function(d) { return d.display; })
    
    e.append("div")
      .classed("close", true)
      // .attr("data-attr", config.style.fontColorActive)
    // e.append("div")
    //   .text(function(d) { return d.key; })
      // .style("transform", function(d,i){ return "rotate(90deg)"; })
      // .attr("dx", 25)
      // .attr("dy", 5)
      // .style("opacity", function(d){ return keywordsOpacityScale(d.values.length); })


    e
      // .transition()
      // .delay(400)
      // .duration(0)
      .style("transform", function(d,i){ 
        var level = (d.key.match(/:/g) || []).length;
        var indent = level * levelIndent * 0.707; // cos(45°) ≈ 0.707
        return "translate(" + (d.x + indent) + "px," + indent + "px) rotate(45deg)"; 
      })
      .style("font-size", function(d) { return effectiveScale(d) + "px"; })
      .style("opacity", 1)

    select.exit()
      // .transition()
      // .duration(500)
      .style("opacity", 0)
      // .transition()
      // .duration(500)
      .remove();

    if(words.length === 0) return

    var w = getTranslateForList(words);

    container
      .style("transform", function(d,i){ return "translate(" + w + "px,0px)"; })

  }

  tags.updateAll = function(clear){
    tags.update();
    tags.highlightWords(filterWords);

    setTimeout(function(){
      canvas.project();
      tags.updateHash(clear);
    },50);

  }

  tags.reset = function(){
    filterWords = []
    state.search = "";  // Clear search term
    tags.update();
    tags.highlightWords(filterWords);
    tags.updateHash();  // Update hash when resetting
    // canvas.highlight();
    // canvas.project()
  }

  tags.setFilterWords = function(words){
    // compare words with filterWords and olny update if different
    if(_.isEqual(words, filterWords)) return;

    filterWords = words;
    tags.updateAll();
  }

  tags.getFilterWords = function(){
    return filterWords;
  }

  tags.getSearchTerm = function(){
    return state.search;
  }

  tags.mouseclick = function (d) {
    lock = true;

    if(filterWords.indexOf(d.key)>-1){
      _.remove(filterWords,function(d2){ return d2 == d.key; });
      if(d.key.indexOf(":") > -1){
        // Sub-tag deselected: remove it and any deeper children
        filterWords = filterWords.filter(f => !f.startsWith(d.key))
      } else {
        // Top-level category deselected: also remove all its children
        filterWords = filterWords.filter(f => !f.startsWith(d.key + ":"))
      }
    } else {
      filterWords.push(d.key);
    }
    // c(filterWords);
    tags.updateAll(true);

    lock = false
  }



  tags.updateHash = function(clear){
    var hash = window.location.hash.slice(1);
    var params = new URLSearchParams(hash);
    params.set("filter", filterWords);
    if(filterWords.length === 0) params.delete("filter");
    
    // Add search term to hash
    if(state.search && state.search !== ""){
      params.set("search", state.search);
    } else {
      params.delete("search");
    }
    
    if(clear){
      params.delete("ids");
    }
    
    var newHash = params.toString().replaceAll("%2C", ",")

    console.log("updateHashtags tags", clear, newHash, hash)

    if(newHash !== hash){
      window.location.hash = params.toString().replaceAll("%2C", ",")
    }
  }

  tags.mouseleave = function (d) {
    if(lock) return;

    container
      .selectAll(".tag")
      .style("opacity", 1)

    data.forEach(function(d){ d.highlight = d.active; })

    if(tooltip) tooltip.style("display", "none");

    canvas.highlight();
  }

  tags.mouseenter = function (d1) {
    if(lock) return;

    var tempFilterWords = _.clone(filterWords);
    tempFilterWords.push(d1.key)

    tags.highlightWords(tempFilterWords);

    if(tooltip) {
      var count = data.filter(function(d){ return d.highlight; }).length;
      var label = count === 1 ? "1 photo" : count + " photos";
      tooltip
        .text(label)
        .style("display", "block");
    }
  }

  tags.mousemove = function () {
    if(tooltip) {
      tooltip
        .style("left", (d3.event.clientX + 14) + "px")
        .style("top",  (d3.event.clientY - 28) + "px");
    }
  }

  tags.filterWords = function(words){
    
    tags.filter(words,1);

    container
      .selectAll(".tag")
      .style("opacity", function(d){
        return d.values.some(function(d){ return d.active; }) ? 1 : 0.2;
      })

    canvas.highlight();
  }

  tags.highlightWords = function(words){
    
    tags.filter(words,1);

    container
      .selectAll(".tag")
      .style("opacity", function(d){
        return d.values.some(function(d){ return d.highlight; }) ? 1 : 0.2;
      })

      canvas.highlight();
  }

  tags.search = function(query){

    state.search = query
    
    tags.filter(filterWords, true);
    tags.update();
    canvas.highlight();
    canvas.project();
    
    // Update hash with search term
    tags.updateHash();
  }

  return tags;

}


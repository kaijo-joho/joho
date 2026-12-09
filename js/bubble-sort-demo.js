(() => {
  "use strict";

  const demo = window.AlgorithmDemo;
  const demoRoot = document.getElementById("bubble-sort");
  if (!demoRoot) return;
  const container = document.getElementById("arycontainer");
  const description = document.getElementById("description");
  const lengthInput = document.getElementById("arrayLength1");
  const newArrayButton = document.getElementById("newArrayButton");
  const restartButton = document.getElementById("restartButton");
  const backButton = document.getElementById("backButton");
  const nextButton = document.getElementById("nextButton");

  let divs = [];
  let initialValues = [];
  let history = [];
  let i = 0;
  let j = 0;
  let activeIndex = null;
  let phase = "compare";
  let stepCount = 0;
  let countCompare = 0;
  let countSwap = 0;
  let completed = false;

  function initialize(createNewArray) {
    if (createNewArray || initialValues.length === 0) {
      const arrayLength = demo.clampArrayLength(lengthInput, 8);
      initialValues = demo.shuffledRange(arrayLength);
    } else {
      lengthInput.value = initialValues.length;
    }

    divs = demo.renderArray(container, initialValues);
    history = [];
    i = 0;
    j = divs.length - 2;
    activeIndex = null;
    phase = "compare";
    stepCount = 0;
    countCompare = 0;
    countSwap = 0;
    completed = false;
    description.innerHTML = `バブルソートを開始します（<b>次へ</b>を押してください）。`;
    updateUi();
  }

  function captureState() {
    return {
      tiles: demo.captureTiles(divs),
      i,
      j,
      activeIndex,
      phase,
      stepCount,
      countCompare,
      countSwap,
      completed,
      description: description.innerHTML
    };
  }

  function restoreState(state) {
    demo.restoreTiles(divs, state.tiles);
    i = state.i;
    j = state.j;
    activeIndex = state.activeIndex;
    phase = state.phase;
    stepCount = state.stepCount;
    countCompare = state.countCompare;
    countSwap = state.countSwap;
    completed = state.completed;
    description.innerHTML = state.description;
    updateUi();
  }

  function nextStep() {
    if (completed) return;
    history.push(captureState());
    stepCount += 1;

    if (phase === "compare") {
      divs.forEach(valueElement => {
        valueElement.classList.remove("highlighted", "swapped");
      });
      activeIndex = j;
      divs[j].classList.add("highlighted");
      divs[j + 1].classList.add("highlighted");
      countCompare += 1;
      description.innerHTML = `インデックス番号<b>${j}</b>の値<b>${divs[j].textContent}</b>と、右隣の値<b>${divs[j + 1].textContent}</b>を比較します。`;
      phase = "resolve";
    } else {
      const leftValue = Number.parseInt(divs[j].textContent, 10);
      const rightValue = Number.parseInt(divs[j + 1].textContent, 10);
      const settledIndex = i;

      if (leftValue > rightValue) {
        [divs[j].textContent, divs[j + 1].textContent] = [divs[j + 1].textContent, divs[j].textContent];
        countSwap += 1;
        divs[j].classList.remove("highlighted");
        divs[j + 1].classList.remove("highlighted");
        divs[j].classList.add("swapped");
        divs[j + 1].classList.add("swapped");
        description.innerHTML = `<b>${leftValue}</b> ＞ <b>${rightValue}</b>なので、2つの値を交換しました。`;
      } else {
        description.innerHTML = `<b>${leftValue}</b> ≦ <b>${rightValue}</b>なので、交換しません。`;
      }

      demo.syncTileLabels(divs);
      j -= 1;
      phase = "compare";

      if (j < i) {
        divs[settledIndex].classList.remove("highlighted", "swapped");
        divs[settledIndex].classList.add("sorted");
        i += 1;

        if (i >= divs.length - 1) {
          divs.forEach(valueElement => {
            valueElement.classList.remove("highlighted", "swapped");
            valueElement.classList.add("sorted");
          });
          description.innerHTML += ` すべての値が整列済みになり、並べ替え完了です。`;
          completed = true;
        } else {
          description.innerHTML += ` インデックス番号<b>${settledIndex}</b>の値が整列済みになりました。`;
          j = divs.length - 2;
        }
      }
    }

    updateUi();
  }

  function previousStep() {
    const state = history.pop();
    if (!state) return;
    restoreState(state);
  }

  function updateUi() {
    demo.updateStats(demoRoot, {
      step: stepCount,
      compare: countCompare,
      swap: countSwap,
      index: activeIndex ?? "—"
    });
    demo.updateActionButtons({
      backButton,
      nextButton,
      historyLength: history.length,
      completed
    });
  }

  newArrayButton.addEventListener("click", () => initialize(true));
  restartButton.addEventListener("click", () => initialize(false));
  backButton.addEventListener("click", previousStep);
  nextButton.addEventListener("click", nextStep);
  demo.bindEnter(lengthInput, () => initialize(true));
  initialize(true);
})();

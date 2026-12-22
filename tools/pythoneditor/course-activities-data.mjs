// 公開例文の自主練習。授業の成績には用いない。
export const exampleActivities = {
  "py11": [
    {
      "step": 7,
      "task": "−9を4で割り、商と余りから元の数に戻してみよう。",
      "code": "print(-9 // 4)\nprint(-9 % 4)\nprint(4 * (-9 // 4) + (-9 % 4))",
      "predict": "商は−2と−3のどちら？ 余りの符号も予想しよう。",
      "compare": "−9を9に替えたときと比べ、4×商＋余りを確認しよう。",
      "question": "−9を4で割った商と余りは？",
      "choices": [
        "−2 と 1",
        "−3 と 3",
        "−2 と −1"
      ],
      "answer": 1,
      "why": "−2.25以下で最も大きな整数は−3です。4×(−3)＋3＝−9。正の4で割った余りは0以上4未満です。",
      "id": "py11-1",
      "kind": "example",
      "title": "負の商を検算する",
      "minutes": 3,
      "optional": false,
      "steps": [
        {
          "label": "見本の −9 のまま実行して、商・余り・元の数を確かめる。",
          "output": "-3\n3\n-9"
        },
        {
          "label": "すべての −9 を 9 に替えて実行する。",
          "output": "2\n1\n9"
        }
      ]
    }
  ],
  "py13": [
    {
      "step": 2,
      "task": "abs は絶対値を返す関数です。−7の絶対値を保存したときと、表示した結果を保存したときを比べよう。",
      "code": "a = abs(-7)\nb = print(7)\nprint(\"a\", a)\nprint(\"b\", b)",
      "predict": "最初に表示される行と、bに入る値を予想しよう。",
      "compare": "2行目の print を abs に変更。出力行数と保存値はどう変わった？",
      "question": "最初のコードで a と b に入る値は？",
      "choices": [
        "両方7",
        "7 と None",
        "None と 7"
      ],
      "answer": 1,
      "why": "print は7を画面に出して None を返します。表示された数がそのまま代入されたわけではありません。",
      "id": "py13-1",
      "kind": "example",
      "title": "表示と戻り値を見分ける",
      "minutes": 4,
      "optional": false,
      "steps": [
        {
          "label": "見本のまま実行して、a と b の値を確かめる。",
          "output": "7\na 7\nb None"
        },
        {
          "label": "2行目の print を abs に替えて実行する。",
          "output": "a 7\nb 7"
        }
      ]
    }
  ],
  "py21": [
    {
      "step": 7,
      "task": "教材用の合言葉は半角小文字の blue です。入力した文字を角括弧で囲んで表示します。",
      "code": "word = input(\"合言葉 \")\nprint(\"[\" + word + \"]\")\nif word == \"blue\":\n    print(\"はい\")\nelse:\n    print(\"いいえ\")",
      "predict": "blue、Blue、末尾に空白のある blue、空入力でどうなる？",
      "compare": "4通りを試してから == を != に替え、同じ入力で比べよう。",
      "question": "元の条件で「はい」になるものは？",
      "choices": [
        "blue と Blue",
        "blue だけ",
        "最初の3つ"
      ],
      "answer": 1,
      "why": "大文字と小文字、余分な空白も区別します。!= に替えると真と偽が反対になります。",
      "id": "py21-1",
      "kind": "example",
      "title": "文字列の一致を試す",
      "minutes": 5,
      "optional": false,
      "steps": [
        {
          "label": "「blue」で実行する。",
          "output": "[blue]\nはい",
          "inputs": [
            "blue"
          ]
        },
        {
          "label": "先頭が大文字の「Blue」で実行する。",
          "output": "[Blue]\nいいえ",
          "inputs": [
            "Blue"
          ]
        },
        {
          "label": "「blue」の末尾に半角スペースで実行する。",
          "output": "[blue ]\nいいえ",
          "inputs": [
            "blue "
          ]
        },
        {
          "label": "文字を入れずに Enterで実行する。",
          "output": "[]\nいいえ",
          "inputs": [
            ""
          ]
        },
        {
          "label": "== を != に替え、「blue」で実行する。",
          "output": "[blue]\nいいえ",
          "inputs": [
            "blue"
          ]
        },
        {
          "label": "!= のまま、先頭が大文字の「Blue」で実行する。",
          "output": "[Blue]\nはい",
          "inputs": [
            "Blue"
          ]
        },
        {
          "label": "!= のまま、「blue」の末尾に半角スペースで実行する。",
          "output": "[blue ]\nはい",
          "inputs": [
            "blue "
          ]
        },
        {
          "label": "!= のまま、文字を入れずに Enterで実行する。",
          "output": "[]\nはい",
          "inputs": [
            ""
          ]
        }
      ]
    },
    {
      "step": 13,
      "task": "10代のうち13歳以上の年齢を判定しよう。",
      "code": "age = 13\nprint(age >= 13 and age < 20)",
      "predict": "12と13、19と20のどこで真偽が変わる？",
      "compare": "4通りを試してから、下限の等号を外そう。変わる年齢は？",
      "question": "元の条件で True になる年齢は？",
      "choices": [
        "19と20",
        "13と19",
        "12と13"
      ],
      "answer": 1,
      "why": "下限の13は含まれ、上限の20は含まれません。境界のすぐ隣も比べると等号の役割が分かります。",
      "id": "py21-4",
      "kind": "example",
      "title": "年齢の境界を両側から調べる",
      "minutes": 2,
      "optional": true,
      "steps": [
        {
          "label": "age を 12 にして実行する。",
          "output": "False",
          "codeLines": [
            "age = 12"
          ]
        },
        {
          "label": "age を 13 にして実行する。",
          "output": "True",
          "codeLines": [
            "age = 13"
          ]
        },
        {
          "label": "age を 19 にして実行する。",
          "output": "True",
          "codeLines": [
            "age = 19"
          ]
        },
        {
          "label": "age を 20 にして実行する。",
          "output": "False",
          "codeLines": [
            "age = 20"
          ]
        },
        {
          "label": "age を 13 に戻し、>= を > に替えて実行する。",
          "output": "False",
          "codeLines": [
            "age = 13"
          ]
        }
      ]
    },
    {
      "step": 8,
      "task": "1〜10の整数を同じ確率で選んで、3色に分けます。まず固定値で調べよう。",
      "code": "n = 2\nif n <= 2:\n    print(\"赤\")\nelif n <= 5:\n    print(\"青\")\nelse:\n    print(\"緑\")",
      "predict": "赤、青、緑になる整数はそれぞれ何個？",
      "compare": "2、3、5、6で確かめ、必要なら先頭を import random と n = random.randint(1, 10) の2行に替えよう。",
      "question": "赤・青・緑の順に、何通りずつ？",
      "choices": [
        "2・3・5",
        "2・5・3",
        "3・3・4"
      ],
      "answer": 0,
      "why": "青のうち1と2は先に赤として処理されます。短い試行の結果がこの比と同じになるとは限りません。 余裕があれば、先頭を import random と n = random.randint(1, 10) の2行に替えて試しましょう。",
      "id": "py21-5",
      "kind": "example",
      "title": "くじの区間幅を比べる",
      "minutes": 3,
      "optional": true,
      "steps": [
        {
          "label": "n を 2 にして実行する。",
          "output": "赤",
          "codeLines": [
            "n = 2"
          ]
        },
        {
          "label": "n を 3 にして実行する。",
          "output": "青",
          "codeLines": [
            "n = 3"
          ]
        },
        {
          "label": "n を 5 にして実行する。",
          "output": "青",
          "codeLines": [
            "n = 5"
          ]
        },
        {
          "label": "n を 6 にして実行する。",
          "output": "緑",
          "codeLines": [
            "n = 6"
          ]
        }
      ]
    }
  ],
  "py22": [
    {
      "step": 2,
      "task": "初期値を変えて実行し、それぞれの出力を選びましょう。",
      "code": "i = 10\nwhile i <= 5:\n    print(i)\n    i = i + 1\nprint(\"終了\", i)",
      "predict": "10から始めると、本体は何回？ 最後の表示は出る？",
      "compare": "初期値を4に替え、表示された数と最後の i を比べよう。",
      "question": "初期値10と4での「本体の回数・終了時の値」は？",
      "choices": [
        "0回・10 と 2回・6",
        "0回・10 と 1回・5",
        "1回・11 と 2回・6"
      ],
      "answer": 0,
      "why": "while は本体に入る前に条件を判定します。本体に入るたびに print(i) でそのときの i を表示してから、i を1増やします。while の外にある print は、ループを抜けた後に1回実行されます。",
      "id": "py22-1",
      "kind": "example",
      "title": "初回が偽なら0回",
      "minutes": 3,
      "optional": false,
      "steps": [
        {
          "label": "i = 10 のまま実行する。",
          "output": "終了 10",
          "outputQuestion": {
            "prompt": "i = 10 のとき、画面には何が表示されますか？",
            "choices": [
              "10\n終了 10",
              "終了 10",
              "何も表示されない"
            ],
            "explanation": "初めから条件が偽なので、ループ内の print(i) は0回です。while の外にある print が「終了 10」を表示します。"
          }
        },
        {
          "label": "i = 4 に替えて実行する。",
          "output": "4\n5\n終了 6",
          "outputQuestion": {
            "prompt": "i = 4 のとき、画面には何が表示されますか？",
            "choices": [
              "4\n5\n終了 6",
              "4\n5\n6\n終了 6",
              "4\n5\n終了 5"
            ],
            "explanation": "ループ内の print(i) が4と5を1行ずつ表示します。i が6になると条件が偽になり、while の外にある print が「終了 6」を表示します。"
          }
        }
      ]
    }
  ],
  "py23": [
    {
      "step": 4,
      "task": "同じ初期値で2通りの繰り返しを実行しよう。どちらも最後に a を表示します。",
      "code": "a = 101\nwhile a <= 100:\n    print(a, end=\" \")\n    a = a * 2 + 1\nprint(a)\n\na = 101\nwhile True:\n    print(a, end=\" \")\n    a = a * 2 + 1\n    if a > 100:\n        break\nprint(a)",
      "predict": "2つの本体をそれぞれ何回通る？",
      "compare": "両方の初期値を100にして、最初の結果と比べよう。",
      "question": "101で始めたときの表示は？",
      "choices": [
        "上は101、下は101 203",
        "両方とも101",
        "両方とも101 203"
      ],
      "answer": 0,
      "why": "下は表示と更新の後で初めて判定します。上は最初の条件が偽でも、ループ外の表示を実行します。",
      "id": "py23-1",
      "kind": "example",
      "title": "繰り返しの前と途中で条件を調べる",
      "minutes": 4,
      "optional": false,
      "steps": [
        {
          "label": "2か所とも a = 101 のまま実行する。",
          "output": "101\n101 203"
        },
        {
          "label": "2か所とも a = 100 に替えて実行する。",
          "output": "100 201\n100 201"
        }
      ]
    }
  ],
  "py24": [
    {
      "step": 7,
      "task": "始点と終了値はそのまま、刻みの向きを変えてみよう。",
      "code": "for i in range(5, 1, 1):\n    print(i)\nprint(\"終了\")",
      "predict": "どの数字が表示される？ 終了は表示される？",
      "compare": "最後の引数を −1 に変更して比べよう。",
      "question": "表示される数字は変更前と変更後でどうなる？",
      "choices": [
        "なし → 5から1",
        "なし → 5から2",
        "5のみ → 5から1"
      ],
      "answer": 1,
      "why": "正の刻みで5から1には近づけないので0回です。負の刻みでも終了値は含みません。最後の終了表示はどちらも1回です。",
      "id": "py24-1",
      "kind": "example",
      "title": "空の範囲でも最後は表示",
      "minutes": 4,
      "optional": false,
      "steps": [
        {
          "label": "range(5, 1, 1) のまま実行する。",
          "output": "終了"
        },
        {
          "label": "range の3つ目の引数を −1 に替えて実行する。",
          "output": "5\n4\n3\n2\n終了"
        }
      ]
    }
  ],
  "py25": [
    {
      "step": 2,
      "task": "外側の i によって内側の回数が変わる三角形を作ろう。",
      "code": "for i in range(1, 6):\n    for j in range(i):\n        print(\"*\", end=\"\")\n    print()",
      "predict": "星を出す処理と改行はそれぞれ何回？",
      "compare": "内側を range(5) に変更。形が変わっても変わらない回数は？",
      "question": "元のコードでの星と改行の回数は？",
      "choices": [
        "25と15",
        "15と5",
        "5と5"
      ],
      "answer": 1,
      "why": "内側は1、2、3、4、5回と変わります。改行は外側の各周で1回だけです。",
      "id": "py25-1",
      "kind": "example",
      "title": "行により変わる回数",
      "minutes": 5,
      "optional": true,
      "steps": [
        {
          "label": "内側を range(i) にして実行する。",
          "output": "*\n**\n***\n****\n*****"
        },
        {
          "label": "内側を range(5) に替えてもう一度実行する。",
          "output": "*****\n*****\n*****\n*****\n*****"
        }
      ]
    }
  ],
  "py31": [
    {
      "step": 14,
      "title": "全員の得点に5点を足す",
      "task": "2つのループを順に実行します。どちらも同じ4人の得点から始めます。",
      "code": "scores = [82, 64, 91, 70]\nfor x in scores:\n    x = x + 5\nprint(scores)\n\nscores = [82, 64, 91, 70]\nfor i in range(len(scores)):\n    scores[i] = scores[i] + 5\nprint(scores)",
      "predict": "それぞれの表示で、先頭の得点はいくつになりますか。",
      "compare": "上のループ内に print(x) を足して、x の値と最後に出るリストを比べましょう。",
      "question": "上と下のリストの先頭は、順に何点ですか。",
      "choices": [
        "87点と87点",
        "82点と82点",
        "82点と87点"
      ],
      "answer": 2,
      "why": "x に新しい数を入れても、取り出し元の要素は変わりません。下では scores[i] に代入しています。代入先を左辺で見分けましょう。",
      "id": "py31-1",
      "kind": "example",
      "minutes": 5,
      "optional": false,
      "steps": [
        {
          "label": "見本のまま実行し、2つのリストを確かめる。",
          "output": "[82, 64, 91, 70]\n[87, 69, 96, 75]"
        },
        {
          "label": "上のループ内の x = x + 5 の直後に print(x) を加えて実行する。",
          "output": "87\n69\n96\n75\n[82, 64, 91, 70]\n[87, 69, 96, 75]"
        }
      ]
    }
  ],
  "py32": [
    {
      "step": 5,
      "title": "面積を表示する関数と返す関数",
      "task": "関数の中で表示した数と、呼び出し元が受け取った値を区別して追いましょう。",
      "code": "def show_area(base, height):\n    print(base * height / 2)\n\ndef area(base, height):\n    return base * height / 2\n\na = show_area(8, 3)\nb = area(8, 3)\nprint(b)\nprint(a, b)",
      "predict": "最初の2行はそれぞれどの print が表示しますか。最後の行に並ぶ値は何ですか。",
      "compare": "受け取った値のうち数値の方だけを使い、最後に面積の2倍を表示しましょう。高さを変えて確かめます。",
      "question": "高さ3のとき、変数 a と b の値は順にどれですか。",
      "choices": [
        "None と 12.0",
        "12.0 と None",
        "12.0 と 12.0"
      ],
      "answer": 0,
      "why": "show_area は表示した後、return がないので None を返します。area が返した数は b に入り、次の計算に使えます。",
      "id": "py32-1",
      "kind": "example",
      "minutes": 5,
      "optional": false,
      "steps": [
        {
          "label": "見本のまま実行し、関数内の表示と a・b の値を確かめる。",
          "output": "12.0\n12.0\nNone 12.0"
        },
        {
          "label": "最後に print(b * 2) を加え、高さ3のまま実行する。",
          "output": "12.0\n12.0\nNone 12.0\n24.0"
        },
        {
          "label": "2つの関数呼び出しの高さを両方とも5に替えて実行する。",
          "output": "20.0\n20.0\nNone 20.0\n40.0"
        }
      ]
    }
  ],
  "py33": [
    {
      "step": 9,
      "title": "行ごとに違う長さを読む",
      "task": "行番号を1から付けて、1行の値を横に並べます。添字と表示番号を区別しましょう。",
      "code": "rows = [[8], [6, 3], [5, 4, 2]]\nfor i in range(len(rows)):\n    print(i + 1, \"行目\", end=\" \")\n    for j in range(len(rows[i])):\n        print(rows[i][j], end=\" \")\n    print()",
      "predict": "各行の値の個数と、改行する回数を予想しましょう。行番号は個数に含めません。",
      "compare": "内側の範囲だけを len(rows[0]) に変えます。2行目と3行目のどの値が表示されなくなりましたか。",
      "question": "最初のコードで表示するリスト内の値の総数と改行回数はどれですか。",
      "choices": [
        "6個・3回",
        "6個・6回",
        "3個・3回"
      ],
      "answer": 0,
      "why": "行ごとに1、2、3個の値を表示し、各行の終わりだけで改行します。行番号は添字 i に1を足して表示しています。",
      "id": "py33-1",
      "kind": "example",
      "minutes": 5,
      "optional": false,
      "steps": [
        {
          "label": "len(rows[i]) のまま実行する。",
          "output": "1 行目 8 \n2 行目 6 3 \n3 行目 5 4 2"
        },
        {
          "label": "内側の len(rows[i]) を len(rows[0]) に替えて実行する。",
          "output": "1 行目 8 \n2 行目 6 \n3 行目 5"
        }
      ]
    }
  ],
  "py34": [
    {
      "step": 19,
      "title": "区分と料金を一緒に取り出す",
      "task": "土日料金から平日の2割引料金を求めます。items() で取り出した1組を name と price の2変数で受け取ります。",
      "code": "prices = {\"幼児\": 0, \"小人\": 5000, \"中人\": 7000, \"一般\": 8400}\nprint(prices.items())\nfor name, price in prices.items():\n    print(name, int(price * 0.8), price)",
      "predict": "items() の各組に何が並びますか。最後の行の平日料金を予想しましょう。",
      "compare": "ループを for name in prices: に替え、最初に price = prices[name] を字下げして加えます。表示順と料金を比べましょう。",
      "question": "最初のコードの中人の行に表示される金額は、順にいくらですか。",
      "choices": [
        "7,000円と5,600円",
        "5,600円と7,000円",
        "1,400円と7,000円"
      ],
      "answer": 1,
      "why": "items() からキーと値の組を登録順に取り出せます。中人の土日は7,000円、平日はその8割です。どちらの書き方でも同じ料金表ができます。",
      "id": "py34-1",
      "kind": "example",
      "minutes": 5,
      "optional": false,
      "steps": [
        {
          "label": "items() で区分と料金を取り出す見本を実行する。",
          "output": "dict_items([('幼児', 0), ('小人', 5000), ('中人', 7000), ('一般', 8400)])\n幼児 0 0\n小人 4000 5000\n中人 5600 7000\n一般 6720 8400",
          "codeLines": [
            "for name, price in prices.items():"
          ]
        },
        {
          "label": "for name in prices: に替え、ループの最初に price = prices[name] を加えて実行する。",
          "output": "dict_items([('幼児', 0), ('小人', 5000), ('中人', 7000), ('一般', 8400)])\n幼児 0 0\n小人 4000 5000\n中人 5600 7000\n一般 6720 8400",
          "codeLines": [
            "for name in prices:",
            "price = prices[name]"
          ]
        }
      ]
    }
  ],
  "py41": [
    {
      "step": 4,
      "title": "添字と比較回数の違い",
      "task": "先頭から1個ずつ調べます。値が一致した比較も数え、見つからなければ添字の欄に −1 を表示します。",
      "code": "values = [8, 11, 4, 13, 7]\ntarget = 4\nindex = -1\ncount = 0\nfor i in range(len(values)):\n    count += 1\n    if values[i] == target:\n        index = i\n        break\nprint(index, count)",
      "predict": "4は何番目にありますか。表示される2つの数は同じですか。",
      "compare": "target を8、7、6に替え、添字と比較回数を表にしましょう。最後の2回の実行で同じになるのはどちらの数ですか。",
      "question": "7を探した場合と6を探した場合の「添字、比較回数」は順にどれですか。",
      "choices": [
        "（4, 4）と（−1, 5）",
        "（4, 5）と（−1, 4）",
        "（4, 5）と（−1, 5）"
      ],
      "answer": 2,
      "why": "添字は0から、比較回数は1回目から数えます。末尾にあるか、どこにもないかは5回目の比較で初めて区別できます。",
      "id": "py41-1",
      "kind": "example",
      "minutes": 5,
      "optional": true,
      "steps": [
        {
          "label": "target を 4 にして実行する。",
          "output": "2 3"
        },
        {
          "label": "target を 8 にして実行する。",
          "output": "0 1"
        },
        {
          "label": "target を 7 にして実行する。",
          "output": "4 5"
        },
        {
          "label": "target を 6 にして実行する。",
          "output": "-1 5"
        }
      ]
    }
  ],
  "py42": [
    {
      "step": 5,
      "title": "見つからない値を昇順と降順で探す",
      "task": "左端・中央・右端の添字と中央の値を1行ずつ追います。偶数個の中央は左寄りを使います。",
      "code": "data = [2, 5, 9, 14, 20, 27, 35]\ntarget = 18\nleft = 0\nright = len(data) - 1\nwhile left <= right:\n    mid = (left + right) // 2\n    print(left, mid, right, data[mid])\n    if data[mid] == target:\n        break\n    if data[mid] < target:\n        left = mid + 1\n    else:\n        right = mid - 1\nprint(\"終了時の両端\", left, right)",
      "predict": "14と18を比べたら次にどちら側を残しますか。降順でも同じ側でしょうか。",
      "compare": "data を [35, 27, 20, 14, 9, 5, 2] に替え、中央の値を調べる < を > に替えて実行しましょう。各行の中央の値と両端を比較します。",
      "question": "降順で18を探すとき、中央の値はどの順に現れますか。",
      "choices": [
        "14 → 5 → 2",
        "14 → 27 → 20",
        "14 → 27 → 35"
      ],
      "answer": 1,
      "why": "降順では14より大きい数は左側です。27より小さい数はその右側なので、最後に20を調べます。未発見でも正しい側を調べたか表で確かめられます。",
      "id": "py42-1",
      "kind": "example",
      "minutes": 10,
      "optional": true,
      "steps": [
        {
          "label": "昇順の data を使い、target = 18 のまま実行する。",
          "output": "0 3 6 14\n4 5 6 27\n4 4 4 20\n終了時の両端 4 3"
        },
        {
          "label": "data を [35, 27, 20, 14, 9, 5, 2] に替え、if data[mid] < target の < を > に替えて実行する。",
          "output": "0 3 6 14\n0 1 2 27\n2 2 2 20\n終了時の両端 3 2"
        }
      ]
    }
  ],
  "py43": [
    {
      "step": 10,
      "title": "1周で交換がなければ終了",
      "task": "末尾から左へ比較し、1周で一度も交換しなければ終了します。比較と交換を別々に数えます。",
      "code": "a = [1, 2, 3, 4, 5, 6, 7, 8]\nearly = True\nchecks = 0\nswaps = 0\nfor i in range(len(a) - 1):\n    changed = False\n    for j in range(len(a) - 1, i, -1):\n        checks += 1\n        if a[j - 1] > a[j]:\n            a[j - 1], a[j] = a[j], a[j - 1]\n            swaps += 1\n            changed = True\n    if early and not changed:\n        break\nprint(a, checks, swaps)",
      "predict": "すでに並んでいる8個の数では、何回比較すれば終了できますか。",
      "compare": "整列済み、3と4だけ逆、全て逆順の3通りで early を True と False にして、結果・比較回数・交換回数を記録しましょう。",
      "question": "早く終了できる版で、3通りの比較回数は順にどれですか。",
      "choices": [
        "7・13・28回",
        "7・7・28回",
        "0・7・28回"
      ],
      "answer": 0,
      "why": "最初の周で7回比較します。交換が1度あれば、次の6回で交換がないことを確かめます。逆順では毎周交換するので比較を省けません。",
      "id": "py43-1",
      "kind": "example",
      "minutes": 12,
      "optional": true,
      "steps": [
        {
          "label": "整列済みの [1, 2, 3, 4, 5, 6, 7, 8] を early = True で実行する。",
          "output": "[1, 2, 3, 4, 5, 6, 7, 8] 7 0",
          "codeLines": [
            "early = True"
          ]
        },
        {
          "label": "整列済みの [1, 2, 3, 4, 5, 6, 7, 8] を early = False で実行する。",
          "output": "[1, 2, 3, 4, 5, 6, 7, 8] 28 0",
          "codeLines": [
            "early = False"
          ]
        },
        {
          "label": "3と4を入れ替えた [1, 2, 4, 3, 5, 6, 7, 8] を early = True で実行する。",
          "output": "[1, 2, 3, 4, 5, 6, 7, 8] 13 1",
          "codeLines": [
            "early = True"
          ]
        },
        {
          "label": "3と4を入れ替えた [1, 2, 4, 3, 5, 6, 7, 8] を early = False で実行する。",
          "output": "[1, 2, 3, 4, 5, 6, 7, 8] 28 1",
          "codeLines": [
            "early = False"
          ]
        },
        {
          "label": "逆順の [8, 7, 6, 5, 4, 3, 2, 1] を early = True で実行する。",
          "output": "[1, 2, 3, 4, 5, 6, 7, 8] 28 28",
          "codeLines": [
            "early = True"
          ]
        },
        {
          "label": "逆順の [8, 7, 6, 5, 4, 3, 2, 1] を early = False で実行する。",
          "output": "[1, 2, 3, 4, 5, 6, 7, 8] 28 28",
          "codeLines": [
            "early = False"
          ]
        }
      ]
    }
  ],
  "py44": [
    {
      "step": 5,
      "title": "交換しない周を見つける",
      "task": "各周で未整列部分の先頭の添字、最小値の添字、交換の有無、処理後の配列を表示します。最小値が同じなら先に見つけた位置を使います。",
      "code": "a = [4, 2, 4, 1, 2]\nchecks = 0\nswaps = 0\nfor i in range(len(a) - 1):\n    pos = i\n    for j in range(i + 1, len(a)):\n        checks += 1\n        if a[j] < a[pos]:\n            pos = j\n    if pos != i:\n        a[i], a[pos] = a[pos], a[i]\n        swaps += 1\n    print(i, pos, pos != i, a)\nprint(\"比較・交換\", checks, swaps)",
      "predict": "1周目が終わった直後の並びはどうなりますか。2周目も交換が必要ですか。",
      "compare": "最初の print を4スペース深く字下げして交換したときだけ表示させます。どの行が消えますか。",
      "question": "交換しなかった周を1周目から数えた番号と、全体の比較・交換回数はどれですか。",
      "choices": [
        "1・3周目、比較10回・交換2回",
        "2・4周目、比較10回・交換2回",
        "2・4周目、比較8回・交換2回"
      ],
      "answer": 1,
      "why": "2周目は2、4周目は4が既に未整列部分の先頭にあります。交換しない周でも残りの要素と比べて先頭を確定します。",
      "id": "py44-1",
      "kind": "example",
      "minutes": 6,
      "optional": false,
      "steps": [
        {
          "label": "見本のまま実行し、交換しない周にも表示があることを確かめる。",
          "output": "0 3 True [1, 2, 4, 4, 2]\n1 1 False [1, 2, 4, 4, 2]\n2 4 True [1, 2, 2, 4, 4]\n3 3 False [1, 2, 2, 4, 4]\n比較・交換 10 2"
        },
        {
          "label": "最初の print を4スペース深く字下げし、交換した周だけ表示する。",
          "output": "0 3 True [1, 2, 4, 4, 2]\n2 4 True [1, 2, 2, 4, 4]\n比較・交換 10 2"
        }
      ]
    }
  ],
  "py45": [
    {
      "step": 6,
      "title": "同点の2人の順を追う",
      "task": "紙の上で、先にある4にA、後の4にBと印を付けましょう。数を小さい順に並べ、既に並んだ部分から右に1個ずらすたびに1回と数えます。",
      "code": "a = [2, 4, 1, 4, 3]\nmoves = 0\nfor i in range(1, len(a)):\n    value = a[i]\n    j = i - 1\n    while j >= 0 and a[j] > value:\n        a[j + 1] = a[j]\n        moves += 1\n        j -= 1\n    a[j + 1] = value\n    print(i, a, moves)",
      "predict": "後の4を挿入するとき、先の4は右に動きますか。",
      "compare": "値を比べる > を >= に変更し、i が3の行を比べます。紙の上でもAとBを動かしてみましょう。",
      "question": "最後の同点の順と移動の総数は > と >= でそれぞれどれですか。",
      "choices": [
        "AB・4回とAB・4回",
        "BA・5回とAB・4回",
        "AB・4回とBA・5回"
      ],
      "answer": 2,
      "why": "等号を入れると後から来た4が先の4の前に入ります。点数だけを表示すると違いが見えないので、印と移動回数を使って区別します。",
      "id": "py45-1",
      "kind": "example",
      "minutes": 6,
      "optional": false,
      "steps": [
        {
          "label": "比較を > のままにして実行する。",
          "output": "1 [2, 4, 1, 4, 3] 0\n2 [1, 2, 4, 4, 3] 2\n3 [1, 2, 4, 4, 3] 2\n4 [1, 2, 3, 4, 4] 4"
        },
        {
          "label": "値を比べる > を >= に替え、i が3の行を比べる。",
          "output": "1 [2, 4, 1, 4, 3] 0\n2 [1, 2, 4, 4, 3] 2\n3 [1, 2, 4, 4, 3] 3\n4 [1, 2, 3, 4, 4] 5"
        }
      ]
    }
  ],
  "py46": [
    {
      "step": 5,
      "title": "ピボットとの比較を数える",
      "task": "位置交換版で値とピボットを比べる回数を数えます。左と右の走査が止まる比較も含め、添字同士の比較は除きます。",
      "code": "def sort_count(a, start, end):\n    if start >= end:\n        return 0\n    pivot = a[(start + end) // 2]\n    left = start\n    right = end\n    count = 0\n    while left <= right:\n        while True:\n            count += 1\n            if a[left] >= pivot:\n                break\n            left += 1\n        while True:\n            count += 1\n            if a[right] <= pivot:\n                break\n            right -= 1\n        if left <= right:\n            a[left], a[right] = a[right], a[left]\n            left += 1\n            right -= 1\n    count += sort_count(a, start, right)\n    count += sort_count(a, left, end)\n    return count\n\ndata = [5, 5]\nchecks = sort_count(data, 0, len(data) - 1)\nprint(data, checks)",
      "predict": "同じ値が2個の場合、左右の走査は何回ずつ値を比べますか。",
      "compare": "[]、[5]、[1, 2, 3, 4]、[6, 3, 2, 0, 7, 1, 4, 5] でも試します。Pythonのコードが比較した位置を追いましょう。",
      "question": "空、1個、同じ値が2個の順に比較回数はどうなりますか。",
      "choices": [
        "0、1、2回",
        "0、0、2回",
        "0、0、0回"
      ],
      "answer": 1,
      "why": "要素が0個か1個なら最初に戻ります。同じ値が2個なら、左右それぞれがピボットと等しいと判定して止まるため、合わせて2回です。",
      "id": "py46-1",
      "kind": "example",
      "minutes": 8,
      "optional": true,
      "steps": [
        {
          "label": "data を [5, 5] にして実行する。",
          "output": "[5, 5] 2"
        },
        {
          "label": "data を [] にして実行する。",
          "output": "[] 0"
        },
        {
          "label": "data を [5] にして実行する。",
          "output": "[5] 0"
        },
        {
          "label": "data を [1, 2, 3, 4] にして実行する。",
          "output": "[1, 2, 3, 4] 8"
        },
        {
          "label": "data を [6, 3, 2, 0, 7, 1, 4, 5] にして実行する。",
          "output": "[0, 1, 2, 3, 4, 5, 6, 7] 40"
        }
      ]
    }
  ],
  "py51": [
    {
      "step": 11,
      "title": "0から1までを何点に分けるか",
      "task": "刻み幅を指定する arange と、点の個数を指定する linspace を比べます。各行に個数、末尾、配列全体を表示します。",
      "code": "import numpy as np\n\na = np.arange(0, 1, 0.1)\nb = np.linspace(0, 1, 11)\nprint(len(a), a[-1], a)\nprint(len(b), b[-1], b)\n\nc = np.arange(0.1, 0.4, 0.1)\nprint(len(c), c[-1], c)",
      "predict": "0と1を両方含めて0.1刻みに並べると、間隔の数と点の数はそれぞれいくつですか。",
      "compare": "最初の2行で末尾と個数を比べます。3行目では小数の計算誤差で終了値の0.4まで入るか調べ、linspace の点数を10にした結果とも比べましょう。",
      "question": "最初の b にある点の数、隣り合う点の間隔の数、最後の値はどれですか。",
      "choices": [
        "11点・10区間・1",
        "10点・9区間・1",
        "11点・11区間・1.1"
      ],
      "answer": 0,
      "why": "両端を含む11点の間には10区間あります。arange は終了値を含めない指定ですが、小数の刻みでは誤差で個数が変わる場合があります。必要な点数が決まっていれば linspace が便利です。",
      "id": "py51-1",
      "kind": "example",
      "minutes": 5,
      "optional": false,
      "steps": [
        {
          "label": "見本を実行し、3つの配列の個数と末尾を確かめる。",
          "output": "10 0.9 [0.  0.1 0.2 0.3 0.4 0.5 0.6 0.7 0.8 0.9]\n11 1.0 [0.  0.1 0.2 0.3 0.4 0.5 0.6 0.7 0.8 0.9 1. ]\n4 0.4 [0.1 0.2 0.3 0.4]"
        },
        {
          "label": "linspace の点数を 11 から 10 に替えて実行する。",
          "output": "10 0.9 [0.  0.1 0.2 0.3 0.4 0.5 0.6 0.7 0.8 0.9]\n10 1.0 [0.         0.11111111 0.22222222 0.33333333 0.44444444 0.55555556\n 0.66666667 0.77777778 0.88888889 1.        ]\n4 0.4 [0.1 0.2 0.3 0.4]"
        }
      ]
    }
  ],
  "py52": [
    {
      "step": 5,
      "title": "時刻5を何歩で計算するか",
      "task": "一次反応で最初の量を100、単位時間あたりの減少割合を0.4とします。時刻5での基準値は式から直接求めた約13.5335です。",
      "code": "import math\n\nk = 0.4\nreference = 100 * math.exp(-k * 5)\nprint(\"基準値\", round(reference, 4))\nfor dt in [1, 0.5, 0.2]:\n    amount = 100\n    steps = round(5 / dt)\n    for i in range(steps):\n        amount -= k * amount * dt\n    print(dt, steps, round(amount, 4), round(abs(amount - reference), 4))",
      "predict": "刻み幅 dt が0.2なら何回更新しますか。刻み幅を半分にすると更新回数はどうなりますか。",
      "compare": "時刻5の量と基準値との差を表にします。次に dt の候補に0.1を追加し、計算回数と誤差の両方を比べましょう。",
      "question": "最初の3通りで、基準値との差が最も小さい刻み幅と更新回数はどれですか。",
      "choices": [
        "0.5、10回",
        "0.2、25回",
        "1、5回"
      ],
      "answer": 1,
      "why": "この例では、刻みを細かくすると変化する量をこまめに計算し直すので、基準値との差が小さくなります。刻みを変えても同じ時刻を比べる理由を考えましょう。",
      "id": "py52-1",
      "kind": "example",
      "minutes": 15,
      "optional": true,
      "steps": [
        {
          "label": "見本を実行し、3つの刻み幅で計算回数と誤差を比べる。",
          "output": "基準値 13.5335\n1 5 7.776 5.7575\n0.5 10 10.7374 2.7961\n0.2 25 12.4364 1.0971"
        },
        {
          "label": "dt の候補に 0.1 を追加して実行する。",
          "output": "基準値 13.5335\n1 5 7.776 5.7575\n0.5 10 10.7374 2.7961\n0.2 25 12.4364 1.0971\n0.1 50 12.9886 0.5449"
        }
      ]
    }
  ],
  "py53": [
    {
      "step": 5,
      "title": "円周率の推定値のばらつき",
      "task": "同じ点数で3回ずつ推定します。1回ごとに新しい点を打ち、点数、3つの推定値、最大値と最小値の差を記録しましょう。",
      "code": "import random\n\nfor n in [100, 1000, 10000]:\n    results = []\n    for trial in range(3):\n        inside = 0\n        for i in range(n):\n            x = random.random()\n            y = random.random()\n            if x * x + y * y <= 1:\n                inside += 1\n        results.append(4 * inside / n)\n    print(n, results, round(max(results) - min(results), 4))",
      "predict": "点数が10倍になったら、推定値は毎回必ず前より円周率に近づくでしょうか。",
      "compare": "9個の推定値と点数ごとの差を記録します。もう一度実行して、差の大小関係が同じになるか確かめましょう。",
      "question": "点数ごとに推定値のばらつきを比べる方法として適切なのはどれですか。",
      "choices": [
        "同じ点数で何度も試し、推定値の広がりを調べる",
        "点数が増えるたびに必ず差が小さくなると決める",
        "円周率に最も近い1回だけを残す"
      ],
      "answer": 0,
      "why": "点数が増えると一般にばらつきは小さくなりますが、少数回の結果は偶然に左右されます。3回の差から言えることと、回数を増やして確かめたいことを分けましょう。",
      "id": "py53-1",
      "kind": "example",
      "minutes": 8,
      "optional": false,
      "steps": [
        {
          "label": "見本を実行し、点数ごとの3つの推定値と差を確かめる。",
          "statistic": "pi-estimates"
        },
        {
          "label": "もう一度実行し、点数ごとの差を前の実行と比べる。",
          "statistic": "pi-estimates"
        }
      ]
    }
  ]
};

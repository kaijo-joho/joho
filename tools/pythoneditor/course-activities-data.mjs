// 公開の例題。授業の成績には用いない。
export const exampleActivities = {
  "py11": [
    {
      "afterId": "demo-py11-step-8102612a",
      "task": "括弧の中の商と余りを先に求め、4 × 商 + 余りで元の数に戻るか確かめましょう。",
      "code": "4 * (-9 // 4) + (-9 % 4)",
      "id": "py11-1",
      "version": "2",
      "kind": "example",
      "title": "負の商を検算する",
      "minutes": 3,
      "optional": false,
      "questions": [
        {
          "prompt": "見本の -9 // 4 と -9 % 4 の値は順にいくつですか？",
          "choices": [
            "-2 と -1",
            "-3 と 3",
            "-2 と 1"
          ],
          "answer": "-3 と 3",
          "explanation": "−9 ÷ 4 は −2.25 です。// はその値以下で最大の整数 −3 を求めます。余りは3で、4 × (−3) + 3 は −9 です。"
        },
        {
          "prompt": "式中の -9 をすべて 9 に替えると、商と余りは順にいくつですか？",
          "choices": [
            "2 と 1",
            "2 と -1",
            "3 と 3"
          ],
          "answer": "2 と 1",
          "explanation": "9を4で割った整数の商は2、余りは1です。式の値は 4 × 2 + 1 で9になります。"
        }
      ]
    }
  ],
  "py13": [
    {
      "afterId": "demo-py13-step-91bb05a0",
      "task": "関数が画面に表示する値と、呼び出し元に返す値を見分けましょう。",
      "code": "a = abs(-7)\nb = print(7)\nprint(\"a\", a)\nprint(\"b\", b)",
      "id": "py13-1",
      "kind": "example",
      "title": "表示と戻り値を見分ける",
      "minutes": 4,
      "optional": false,
      "questions": [
        {
          "prompt": "見本で a と b に入る値は、それぞれどれですか？",
          "choices": [
            "a は 7、b は 7",
            "a は 7、b は None",
            "a は None、b は 7"
          ],
          "answer": "a は 7、b は None",
          "explanation": "abs(-7) は7を返します。print(7) は7を画面に表示し、戻り値の None が b に入ります。"
        },
        {
          "prompt": "2行目を b = abs(7) に替えた場合、画面に出る内容はどれですか？",
          "choices": [
            "7\na 7\nb 7",
            "a 7\nb None",
            "a 7\nb 7"
          ],
          "answer": "a 7\nb 7",
          "explanation": "abs(7) は7を返し、その行では何も表示しません。続く2つの print が a と b を表示します。"
        }
      ]
    }
  ],
  "py21": [
    {
      "afterId": "demo-py21-greater",
      "task": "合言葉は半角小文字の blue です。変数 word の値を変え、角括弧の中の文字列と判定結果を比べましょう。",
      "code": "word = \"blue\"\nprint(\"[\" + word + \"]\")\nif word == \"blue\":\n    print(\"はい\")\nelse:\n    print(\"いいえ\")",
      "why": "== は文字列が同じとき、!= は違うときに真になります。大文字と小文字や、末尾の半角スペースも区別します。",
      "id": "py21-1",
      "kind": "example",
      "title": "文字列の一致を試す",
      "minutes": 5,
      "optional": false,
      "steps": [
        {
          "label": "1行目は word = \"blue\" のまま実行し、角括弧の中と判定結果を確かめましょう。",
          "output": "[blue]\nはい",
          "word": "blue",
          "operator": "=="
        },
        {
          "label": "先頭だけ大文字にして、word = \"Blue\" で実行しましょう。",
          "output": "[Blue]\nいいえ",
          "word": "Blue",
          "operator": "=="
        },
        {
          "label": "すべて小文字に戻し、e の後ろに半角スペースを1つ入れた word = \"blue \" で実行しましょう。",
          "output": "[blue ]\nいいえ",
          "word": "blue ",
          "operator": "=="
        },
        {
          "label": "引用符の間を空にして、word = \"\" で実行しましょう。",
          "output": "[]\nいいえ",
          "word": "",
          "operator": "=="
        },
        {
          "label": "word = \"blue\" に戻し、3行目の == を != に変えて実行しましょう。①と比べてください。",
          "output": "[blue]\nいいえ",
          "word": "blue",
          "operator": "!="
        },
        {
          "label": "!= のまま、word = \"Blue\" に変えて実行しましょう。②と比べてください。",
          "output": "[Blue]\nはい",
          "word": "Blue",
          "operator": "!="
        }
      ]
    },
    {
      "afterId": "demo-py21-and",
      "task": "and でつないだ13歳以上と20歳未満の条件を読み、どちらも満たす年齢を考えましょう。",
      "code": "age = 13\nprint(age >= 13 and age < 20)",
      "id": "py21-4",
      "kind": "example",
      "title": "年齢の上下限を and で調べる",
      "minutes": 2,
      "optional": true,
      "questions": [
        {
          "prompt": "条件式は変えずに age の値を変えます。年齢と出力の組み合わせがすべて正しいものを選んでください。",
          "columns": ["age = 12", "age = 13", "age = 19", "age = 20"],
          "choices": [
            "False、False、True、True",
            "False、True、True、False",
            "True、True、True、False"
          ],
          "answer": "False、True、True、False",
          "explanation": "13と19は両方の条件を満たします。12は下限の条件、20は上限の条件で False になります。"
        },
        {
          "prompt": "age = 13 のとき、>= だけを > に替えると何が表示されますか？",
          "choices": [
            "False",
            "True"
          ],
          "answer": "False",
          "explanation": "13 > 13 は False です。and でつないだ条件の一方が False なので、全体も False です。"
        }
      ]
    },
    {
      "afterId": "demo-py21-elif",
      "task": "if と elif を上からどの順で調べるかを読み、1から10までの整数が色ごとに何個に分かれるか考えましょう。",
      "code": "n = 2\nif n <= 2:\n    print(\"赤\")\nelif n <= 5:\n    print(\"青\")\nelse:\n    print(\"緑\")",
      "id": "py21-5",
      "version": "2",
      "kind": "example",
      "title": "くじの区間幅を比べる",
      "minutes": 3,
      "optional": true,
      "questions": [
        {
          "prompt": "n が2のとき、n <= 2 と n <= 5 はどちらも真です。このコードで表示される色はどれですか？",
          "choices": [
            "赤だけ",
            "青だけ",
            "赤と青"
          ],
          "answer": "赤だけ",
          "explanation": "最初の if に当てはまると「赤」が表示され、続く elif は調べません。"
        },
        {
          "prompt": "1から10までの整数を全部当てはめると、赤・青・緑は順に何個ずつですか？",
          "choices": [
            "2個・5個・3個",
            "2個・3個・5個",
            "3個・3個・4個"
          ],
          "answer": "2個・3個・5個",
          "explanation": "赤は1と2、青は3から5、緑は6から10です。elif を調べるのは、最初の if が False だったときです。"
        }
      ]
    }
  ],
  "py22": [
    {
      "afterId": "demo-py22-loop-counter",
      "task": "見本のコードを読み、初期値ごとに画面に表示される内容を選びましょう。",
      "code": "i = 10\nwhile i <= 5:\n    print(i)\n    i = i + 1\nprint(\"終了\", i)",
      "id": "py22-1",
      "kind": "example",
      "title": "while の最初の判定を追う",
      "minutes": 3,
      "optional": false,
      "questions": [
        {
          "prompt": "見本どおり i = 10 のとき、画面には何が表示されますか？",
          "choices": [
            "10\n終了 10",
            "終了 10",
            "何も表示されない"
          ],
          "answer": "終了 10",
          "explanation": "初めから条件が偽なので、ループ内の print(i) は0回です。while の外にある print が「終了 10」を表示します。"
        },
        {
          "prompt": "1行目を i = 4 に変えたとすると、画面には何が表示されますか？",
          "choices": [
            "4\n5\n終了 6",
            "4\n5\n6\n終了 6",
            "4\n5\n終了 5"
          ],
          "answer": "4\n5\n終了 6",
          "explanation": "ループ内の print(i) が4と5を1行ずつ表示します。i が6になると条件が偽になり、while の外にある print が「終了 6」を表示します。"
        }
      ]
    }
  ],
  "py23": [
    {
      "afterId": "demo-py23-step-3c7ff495",
      "task": "空行を境に上半分と下半分のコードを比べ、a を表示する前後のどちらで条件を調べているか追いましょう。",
      "code": "a = 101\nwhile a <= 100:\n    print(a, end=\" \")\n    a = a * 2 + 1\nprint(a)\n\na = 101\nwhile True:\n    print(a, end=\" \")\n    a = a * 2 + 1\n    if a > 100:\n        break\nprint(a)",
      "id": "py23-1",
      "kind": "example",
      "title": "繰り返しの前と途中で条件を調べる",
      "minutes": 4,
      "optional": false,
      "questions": [
        {
          "prompt": "上半分と下半分を見本どおりに進めると、順に何が表示されますか？",
          "choices": [
            "101\n101",
            "101 203\n101 203",
            "101\n101 203"
          ],
          "answer": "101\n101 203",
          "explanation": "上半分は初回の条件が False なので、ループ外の print が101を表示します。下半分は101を表示して203に更新し、break の後で203を表示します。"
        },
        {
          "prompt": "2か所の a = 101 を、両方とも a = 100 に替えた場合はどうなりますか？",
          "choices": [
            "100 201\n100 201",
            "100\n100 201",
            "100 201\n201"
          ],
          "answer": "100 201\n100 201",
          "explanation": "100は上半分の条件を満たすので、本体を1回通ります。下半分も1回通った後で条件を調べます。どちらも本体で100、ループの外で201を表示します。"
        }
      ]
    }
  ],
  "py24": [
    {
      "afterId": "demo-py24-step-7c65e471",
      "task": "range の始点・終了値・刻みを読み、ループの中と外の表示を区別しましょう。",
      "code": "for i in range(5, 1, 1):\n    print(i)\nprint(\"終了\")",
      "id": "py24-1",
      "kind": "example",
      "title": "range の始点・終了値・刻みを読む",
      "minutes": 4,
      "optional": false,
      "questions": [
        {
          "prompt": "見本どおりの range(5, 1, 1) では何が表示されますか？",
          "choices": [
            "何も表示されない",
            "5\n終了",
            "終了"
          ],
          "answer": "終了",
          "explanation": "5から正の刻みで1へ向かう範囲は空です。ループの外にある print は1回実行されます。"
        },
        {
          "prompt": "3つ目の引数だけを -1 に替え、range(5, 1, -1) にすると何が表示されますか？",
          "choices": [
            "5\n4\n3\n2\n終了",
            "5\n4\n3\n2\n1\n終了",
            "4\n3\n2\n1\n終了"
          ],
          "answer": "5\n4\n3\n2\n終了",
          "explanation": "負の刻みでは5から1ずつ減ります。range は終了値の1を含まないので、2まで表示した後に「終了」が出ます。"
        }
      ]
    }
  ],
  "py25": [
    {
      "afterId": "demo-py25-step-24b86247",
      "task": "外側の i が変わると内側の繰り返し回数がどうなるか、print の位置と合わせて考えましょう。",
      "code": "for i in range(1, 6):\n    for j in range(i):\n        print(\"*\", end=\"\")\n    print()",
      "id": "py25-1",
      "kind": "example",
      "title": "行により変わる回数",
      "minutes": 5,
      "optional": true,
      "questions": [
        {
          "prompt": "内側が range(i) のままなら、どの形が表示されますか？",
          "choices": [
            "*****\n****\n***\n**\n*",
            "*\n**\n***\n****\n*****",
            "*****\n*****\n*****\n*****\n*****"
          ],
          "answer": "*\n**\n***\n****\n*****",
          "explanation": "i は1から5まで変わり、内側のループでその数だけ星を表示します。末尾の print() は外側の各周で1回です。"
        },
        {
          "prompt": "内側を range(5) に替えると、表示される星の合計と改行の回数はどうなりますか？",
          "choices": [
            "星15個・改行5回",
            "星25個・改行25回",
            "星25個・改行5回"
          ],
          "answer": "星25個・改行5回",
          "explanation": "各行で星が5個、全部で5行なので星は25個です。行末での改行は引き続き5回です。"
        }
      ]
    }
  ],
  "py31": [
    {
      "afterId": "demo-py31-step-0435b9d8",
      "task": "同じ得点から始める2つのループを読み、どこに値を代入しているか比べましょう。",
      "code": "scores = [82, 64, 91, 70]\nfor x in scores:\n    x = x + 5\nprint(scores)\n\nscores = [82, 64, 91, 70]\nfor i in range(len(scores)):\n    scores[i] = scores[i] + 5\nprint(scores)",
      "id": "py31-1",
      "kind": "example",
      "title": "全員の得点に5点を足す",
      "minutes": 5,
      "optional": false,
      "questions": [
        {
          "prompt": "上と下の print(scores) が表示するリストは、順にどれですか？",
          "choices": [
            "[87, 69, 96, 75]\n[87, 69, 96, 75]",
            "[82, 64, 91, 70]\n[87, 69, 96, 75]",
            "[82, 64, 91, 70]\n[82, 64, 91, 70]"
          ],
          "answer": "[82, 64, 91, 70]\n[87, 69, 96, 75]",
          "explanation": "上の代入先は取り出した値を入れた変数 x です。下は scores[i] に代入するため、リストの要素が更新されます。"
        },
        {
          "prompt": "上のループ内で x = x + 5 の直後に print(x) を入れたとき、その print が表示する値は順にどれですか？",
          "choices": [
            "87、69、96、75",
            "82、64、91、70",
            "92、74、101、80"
          ],
          "answer": "87、69、96、75",
          "explanation": "x は取り出した得点より5大きくなっています。ループの外の print(scores) では、上のリストは元の得点のままです。"
        }
      ]
    }
  ],
  "py32": [
    {
      "afterId": "demo-py32-step-66735364",
      "task": "関数の中で表示した数と、呼び出し元に戻って次の計算に使える値を見分けましょう。",
      "code": "def show_area(base, height):\n    print(base * height / 2)\n\ndef area(base, height):\n    return base * height / 2\n\na = show_area(8, 3)\nb = area(8, 3)\nprint(b)\nprint(a, b)",
      "id": "py32-1",
      "kind": "example",
      "title": "面積を表示する関数と返す関数",
      "minutes": 5,
      "optional": false,
      "questions": [
        {
          "prompt": "見本では、変数 a と b に順にどの値が入りますか？",
          "choices": [
            "12.0 と None",
            "12.0 と 12.0",
            "None と 12.0"
          ],
          "answer": "None と 12.0",
          "explanation": "show_area は12.0を表示し、return がないので None を返します。area は12.0を返して b に代入されます。"
        },
        {
          "prompt": "最後に print(b * 2) を追加します。その行の出力は、高さが3のままの場合と、呼び出し2か所の高さを5にした場合で順にどれですか？",
          "choices": [
            "24.0 と 40.0",
            "12.0 と 20.0",
            "24.0 と 24.0"
          ],
          "answer": "24.0 と 40.0",
          "explanation": "高さ3なら b は 8 × 3 ÷ 2 の12.0、高さ5なら b は20.0です。追加した行は b を2倍して表示します。"
        }
      ]
    }
  ],
  "py33": [
    {
      "afterId": "demo-py33-step-2181de84",
      "task": "内側のループがどの行の長さを調べているかに注目し、表示される値の個数を考えましょう。",
      "code": "rows = [[8], [6, 3], [5, 4, 2]]\nfor i in range(len(rows)):\n    print(i + 1, \"行目\", end=\" \")\n    for j in range(len(rows[i])):\n        print(rows[i][j], end=\" \")\n    print()",
      "id": "py33-1",
      "kind": "example",
      "title": "行ごとに違う長さを読む",
      "minutes": 5,
      "optional": false,
      "questions": [
        {
          "prompt": "見本で、リスト内の値は合計いくつ表示され、何回改行されますか？ 行番号は値の個数に含めません。",
          "choices": [
            "6個・6回",
            "6個・3回",
            "3個・3回"
          ],
          "answer": "6個・3回",
          "explanation": "行ごとに1個、2個、3個の値を表示します。print() があるのは外側のループの最後なので、改行は3回です。"
        },
        {
          "prompt": "内側の len(rows[i]) だけを len(rows[0]) に替えると、1行目から順に何個ずつ値を表示しますか？",
          "choices": [
            "1個・2個・3個",
            "3個・3個・3個",
            "1個・1個・1個"
          ],
          "answer": "1個・1個・1個",
          "explanation": "rows[0] の長さは1です。毎回その長さを使うので、どの行でも最初の要素だけを表示します。"
        }
      ]
    }
  ],
  "py34": [
    {
      "afterId": "demo-py34-step-950709b0",
      "task": "土日の料金を基に、平日を2割引にします。prices.items() を使うと、キーと値を組にして順に取り出せます。for 文で name に区分、price に料金が入ることに注目しましょう。",
      "code": "prices = {\"幼児\": 0, \"小人\": 5000, \"中人\": 7000, \"一般\": 8400}\nprint(prices.items())\nfor name, price in prices.items():\n    print(name, int(price * 0.8), price)",
      "id": "py34-1",
      "kind": "example",
      "title": "区分と料金を一緒に取り出す",
      "minutes": 5,
      "optional": false,
      "questions": [
        {
          "prompt": "見本のループが「中人」の行に表示する金額は、順にいくらですか？",
          "choices": [
            "7,000円と5,600円",
            "5,600円と7,000円",
            "1,400円と7,000円"
          ],
          "answer": "5,600円と7,000円",
          "explanation": "items() から「中人」と7000の組を取り出します。print では平日の料金 7000 × 0.8 を先に、土日の料金を後に表示します。"
        },
        {
          "prompt": "ループの先頭を for name in prices: に替えます。同じ料金表を表示するため、その直後に加える代入文はどれですか？",
          "choices": [
            "price = name",
            "price = prices[\"name\"]",
            "price = prices[name]"
          ],
          "answer": "price = prices[name]",
          "explanation": "辞書をそのまま繰り返すと name に区分のキーが入ります。prices[name] でそのキーに対応する料金を取り出せます。"
        }
      ]
    }
  ],
  "py41": [
    {
      "afterId": "demo-py41-step-fbdf499a",
      "task": "先頭から探すコードを読み、一致した位置の添字と、そこまでに調べた回数を区別しましょう。",
      "code": "values = [8, 11, 4, 13, 7]\ntarget = 4\nindex = -1\ncount = 0\nfor i in range(len(values)):\n    count = count + 1\n    if values[i] == target:\n        index = i\n        break\nprint(index, count)",
      "id": "py41-1",
      "kind": "example",
      "title": "添字と比較回数の違い",
      "minutes": 5,
      "optional": true,
      "questions": [
        {
          "prompt": "target が8の場合と4の場合で、表示される「添字、比較回数」は順にどれですか？",
          "choices": [
            "（0, 1）と（2, 3）",
            "（1, 1）と（3, 3）",
            "（0, 0）と（2, 2）"
          ],
          "answer": "（0, 1）と（2, 3）",
          "explanation": "添字は0から始まり、最初の比較で count は1になります。8は先頭で、4は3個目で一致して break します。"
        },
        {
          "prompt": "target が7の場合と6の場合で、表示される「添字、比較回数」は順にどれですか？",
          "choices": [
            "（4, 4）と（−1, 5）",
            "（4, 5）と（−1, 4）",
            "（4, 5）と（−1, 5）"
          ],
          "answer": "（4, 5）と（−1, 5）",
          "explanation": "末尾の7は添字4で、見つかるまで5個調べます。6も全5個を調べますが、一致しないので index は −1 のままです。"
        }
      ]
    }
  ],
  "py42": [
    {
      "afterId": "demo-py42-step-bebfc663",
      "task": "昇順と降順で、中央の値を見た後に右側と左側のどちらを残すか考えましょう。",
      "code": "data = [2, 5, 9, 14, 20, 27, 35]\ntarget = 18\nleft = 0\nright = len(data) - 1\nwhile left <= right:\n    mid = (left + right) // 2\n    print(left, mid, right, data[mid])\n    if data[mid] == target:\n        break\n    if data[mid] < target:\n        left = mid + 1\n    else:\n        right = mid - 1\nprint(\"終了時の両端\", left, right)",
      "id": "py42-1",
      "kind": "example",
      "title": "見つからない値を昇順と降順で探す",
      "minutes": 10,
      "optional": true,
      "questions": [
        {
          "prompt": "見本の昇順のリストで18を探すとき、中央の要素の値はどの順に表示されますか？",
          "choices": [
            "14 → 5 → 9",
            "14 → 27 → 20",
            "14 → 20 → 27"
          ],
          "answer": "14 → 27 → 20",
          "explanation": "最初の中央は14です。18は14より大きいので右側へ進み、27より小さいので次に左側の20を調べます。"
        },
        {
          "prompt": "data を [35, 27, 20, 14, 9, 5, 2] にし、if data[mid] < target: の < を > に替えると、中央の値の順と終了時の両端の添字はどうなりますか？",
          "choices": [
            "14 → 5 → 2、終了時（3, 2）",
            "14 → 27 → 20、終了時（4, 3）",
            "14 → 27 → 20、終了時（3, 2）"
          ],
          "answer": "14 → 27 → 20、終了時（3, 2）",
          "explanation": "降順では14より大きい値が左に並びます。27を調べた後で右へ進んで20を見ます。最後に left が3、right が2になり、探索範囲が空です。"
        }
      ]
    }
  ],
  "py43": [
    {
      "afterId": "demo-py43-step-6388aec5",
      "title": "1周で交換がなければ終了",
      "task": "末尾から左へ比較するバブルソートです。early が True なら、交換しなかった周で終了します。False なら最後の周まで続けます。出力の末尾の2つの数は、比較回数と交換回数です。",
      "code": "a = [1, 2, 3, 4, 5, 6, 7, 8]\nearly = True\nchecks = 0\nswaps = 0\nfor i in range(len(a) - 1):\n    changed = False\n    for j in range(len(a) - 1, i, -1):\n        checks = checks + 1\n        if a[j - 1] > a[j]:\n            tmp = a[j - 1]\n            a[j - 1] = a[j]\n            a[j] = tmp\n            swaps = swaps + 1\n            changed = True\n    if early and not changed:\n        break\nprint(a, checks, swaps)",
      "predict": "すでに並んでいる8個の数では、何回比較すれば終了できますか。",
      "compare": "整列済み、3と4だけ逆、全て逆順の3通りで early を True と False にして、結果・比較回数・交換回数を記録しましょう。",
      "question": "早く終了できる版で、3通りの比較回数は順にどれですか。",
      "choices": [
        "7・13・28回",
        "7・7・28回",
        "0・7・28回"
      ],
      "answer": 0,
      "why": "整列済みなら最初の7回の比較で終了します。3と4だけが逆なら、交換した次の周に6回比較して、交換がないと分かります。逆順では毎周交換するので比較を省けません。早く終了しても、交換回数は変わりません。",
      "id": "py43-1",
      "kind": "example",
      "minutes": 12,
      "optional": true,
      "steps": [
        {
          "label": "整列済みの [1, 2, 3, 4, 5, 6, 7, 8] を early = True で実行する。",
          "output": "[1, 2, 3, 4, 5, 6, 7, 8] 7 0",
          "codeLines": [
            "a = [1, 2, 3, 4, 5, 6, 7, 8]",
            "early = True"
          ]
        },
        {
          "label": "整列済みの [1, 2, 3, 4, 5, 6, 7, 8] を early = False で実行する。",
          "output": "[1, 2, 3, 4, 5, 6, 7, 8] 28 0",
          "codeLines": [
            "a = [1, 2, 3, 4, 5, 6, 7, 8]",
            "early = False"
          ]
        },
        {
          "label": "3と4を入れ替えた [1, 2, 4, 3, 5, 6, 7, 8] を early = True で実行する。",
          "output": "[1, 2, 3, 4, 5, 6, 7, 8] 13 1",
          "codeLines": [
            "a = [1, 2, 4, 3, 5, 6, 7, 8]",
            "early = True"
          ]
        },
        {
          "label": "3と4を入れ替えた [1, 2, 4, 3, 5, 6, 7, 8] を early = False で実行する。",
          "output": "[1, 2, 3, 4, 5, 6, 7, 8] 28 1",
          "codeLines": [
            "a = [1, 2, 4, 3, 5, 6, 7, 8]",
            "early = False"
          ]
        },
        {
          "label": "逆順の [8, 7, 6, 5, 4, 3, 2, 1] を early = True で実行する。",
          "output": "[1, 2, 3, 4, 5, 6, 7, 8] 28 28",
          "codeLines": [
            "a = [8, 7, 6, 5, 4, 3, 2, 1]",
            "early = True"
          ]
        },
        {
          "label": "逆順の [8, 7, 6, 5, 4, 3, 2, 1] を early = False で実行する。",
          "output": "[1, 2, 3, 4, 5, 6, 7, 8] 28 28",
          "codeLines": [
            "a = [8, 7, 6, 5, 4, 3, 2, 1]",
            "early = False"
          ]
        }
      ]
    }
  ],
  "py44": [
    {
      "afterId": "demo-py44-step-b3d7e4ac",
      "task": "選択ソートの各周で、最小値の位置が変わるかを追い、比較と交換を分けて数えましょう。",
      "code": "a = [4, 2, 4, 1, 2]\nchecks = 0\nswaps = 0\nfor i in range(len(a) - 1):\n    pos = i\n    for j in range(i + 1, len(a)):\n        checks = checks + 1\n        if a[j] < a[pos]:\n            pos = j\n    if pos != i:\n        tmp = a[i]\n        a[i] = a[pos]\n        a[pos] = tmp\n        swaps = swaps + 1\n    print(i, pos, pos != i, a)\nprint(\"比較・交換\", checks, swaps)",
      "id": "py44-1",
      "kind": "example",
      "title": "交換しない周を見つける",
      "minutes": 6,
      "optional": false,
      "questions": [
        {
          "prompt": "交換しなかった周を1周目から数えた番号と、全体の比較・交換回数はどれですか？",
          "choices": [
            "1・3周目、比較10回・交換2回",
            "2・4周目、比較10回・交換2回",
            "2・4周目、比較8回・交換2回"
          ],
          "answer": "2・4周目、比較10回・交換2回",
          "explanation": "2周目と4周目は最小値が未整列部分の先頭にあり、交換はしません。比較は各周で4、3、2、1回、合計10回です。"
        },
        {
          "prompt": "途中を表示する print(i, pos, pos != i, a) を if pos != i: の中に移すと、何周目の途中経過を表示しますか？",
          "choices": [
            "1周目と3周目",
            "2周目と4周目",
            "1周目から4周目まで全部"
          ],
          "answer": "1周目と3周目",
          "explanation": "if pos != i: の中に入るのは交換がある1周目と3周目です。末尾にある比較・交換回数の表示は別に1回出ます。"
        }
      ]
    }
  ],
  "py45": [
    {
      "afterId": "demo-py45-step-effd8840",
      "task": "最初の4をA、後の4をBとして区別します。挿入ソートで同点の順と、要素を右へずらす回数を追いましょう。",
      "code": "a = [2, 4, 1, 4, 3]\nmoves = 0\nfor i in range(1, len(a)):\n    value = a[i]\n    j = i - 1\n    while j >= 0 and a[j] > value:\n        a[j + 1] = a[j]\n        moves = moves + 1\n        j = j - 1\n    a[j + 1] = value\n    print(i, a, moves)",
      "id": "py45-1",
      "kind": "example",
      "title": "同点の2人の順を追う",
      "minutes": 6,
      "optional": false,
      "questions": [
        {
          "prompt": "見本どおり、値の比較が > のとき、最後の同点の順と全体の移動回数はどれですか？",
          "choices": [
            "B → A、4回",
            "A → B、4回",
            "A → B、5回"
          ],
          "answer": "A → B、4回",
          "explanation": "値が等しいときは右へずらさないので、AがBより先のままです。各周で右にずらす回数は順に0、2、0、2回です。"
        },
        {
          "prompt": "値の比較を a[j] >= value に替えると、最後の同点の順と全体の移動回数はどれですか？",
          "choices": [
            "A → B、5回",
            "B → A、4回",
            "B → A、5回"
          ],
          "answer": "B → A、5回",
          "explanation": "Bを挿入するときにも値が等しいAを右へずらすので、BがAより先になります。右へずらす回数が1回増えて5回です。"
        }
      ]
    }
  ],
  "py46": [
    {
      "afterId": "demo-py46-step-4b157297",
      "title": "ピボットとの比較を数える",
      "task": "位置交換版で値とピボットを比べる回数を数えます。左と右の走査が止まる比較も含め、添字同士の比較は除きます。",
      "code": "def sort_count(a, start, end):\n    if start >= end:\n        return 0\n    pivot = a[(start + end) // 2]\n    left = start\n    right = end\n    count = 0\n    while left <= right:\n        while True:\n            count = count + 1\n            if a[left] >= pivot:\n                break\n            left = left + 1\n        while True:\n            count = count + 1\n            if a[right] <= pivot:\n                break\n            right = right - 1\n        if left <= right:\n            tmp = a[left]\n            a[left] = a[right]\n            a[right] = tmp\n            left = left + 1\n            right = right - 1\n    count = count + sort_count(a, start, right)\n    count = count + sort_count(a, left, end)\n    return count\n\ndata = [5, 5]\nchecks = sort_count(data, 0, len(data) - 1)\nprint(data, checks)",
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
      "afterId": "demo-py51-step-9e1dc0fd",
      "title": "0から1までを何点に分けるか",
      "task": "刻み幅を指定する arange と、点の個数を指定する linspace を比べます。各行に個数、末尾、配列全体を表示します。添字の -1 は末尾を指します。たとえば a[-1] は配列 a の最後の値です。",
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
          "label": "見本を実行し、3つの配列の個数と末尾を比べる。3つ目の配列に終了値の 0.4 が含まれるか確かめる。",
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
      "afterId": "demo-py52-step-2c4a816e",
      "title": "時刻5を何歩で計算するか",
      "task": "一次反応で、Aの最初の量を100、単位時間あたりの減少割合を0.4とします。時刻5の基準値は式から直接求めた約13.5335です。出力の2行目からは、左から順に刻み幅、計算回数、時刻5のAの量、基準値との誤差（差の絶対値）です。",
      "code": "import math\n\nk = 0.4\nreference = 100 * math.exp(-k * 5)\nprint(\"基準値\", round(reference, 4))\nfor dt in [1, 0.5, 0.2]:\n    amount = 100\n    steps = round(5 / dt)\n    for i in range(steps):\n        amount = amount - k * amount * dt\n    print(dt, steps, round(amount, 4), round(abs(amount - reference), 4))",
      "predict": "刻み幅 dt が0.2なら何回更新しますか。刻み幅を半分にすると更新回数はどうなりますか。",
      "compare": "時刻5の量と基準値との差を表にします。次に dt の候補に0.1を追加し、計算回数と誤差の両方を比べましょう。",
      "question": "最初の3通りで、基準値との差が最も小さい刻み幅と更新回数はどれですか。",
      "choices": [
        "0.5、10回",
        "0.2、25回",
        "1、5回"
      ],
      "answer": 1,
      "why": "同じ時刻5まで進めるには、刻み幅を半分にすると計算回数が2倍になります。この例では、Aの残りの量に合わせて減少量をこまめに計算し直すほど、基準値との差が小さくなります。",
      "id": "py52-1",
      "kind": "example",
      "minutes": 15,
      "optional": true,
      "steps": [
        {
          "label": "見本を実行して、刻み幅 dt を小さくすると計算回数と誤差がどう変わるか、3通りの結果を比べましょう。",
          "output": "基準値 13.5335\n1 5 7.776 5.7575\n0.5 10 10.7374 2.7961\n0.2 25 12.4364 1.0971"
        },
        {
          "label": "6行目のリストの末尾に 0.1 を追加して実行しましょう。刻み幅 dt を 0.2 から半分にすると、計算回数と誤差はどう変わりますか？",
          "output": "基準値 13.5335\n1 5 7.776 5.7575\n0.5 10 10.7374 2.7961\n0.2 25 12.4364 1.0971\n0.1 50 12.9886 0.5449"
        }
      ]
    }
  ],
  "py53": [
    {
      "afterId": "demo-py53-step-23470b8c",
      "title": "円周率の推定値のばらつき",
      "task": "点の数を変え、円周率を3回ずつ推定します。出力は左から、点の数、3つの推定値、最大値と最小値の差です。差が小さいほど、3つの値は近くに集まっています。",
      "code": "import random\n\nfor n in [100, 1000, 10000]:\n    results = []\n    for trial in range(3):\n        inside = 0\n        for i in range(n):\n            x = random.random()\n            y = random.random()\n            if x * x + y * y <= 1:\n                inside = inside + 1\n        results.append(4 * inside / n)\n    print(n, results, round(max(results) - min(results), 4))",
      "predict": "点数が10倍になったら、推定値は毎回必ず前より円周率に近づくでしょうか。",
      "compare": "9個の推定値と点数ごとの差を記録します。もう一度実行して、差の大小関係が同じになるか確かめましょう。",
      "question": "点数ごとに推定値のばらつきを比べる方法として適切なのはどれですか。",
      "choices": [
        "同じ点数で何度も試し、推定値の広がりを調べる",
        "点数が増えるたびに必ず差が小さくなると決める",
        "円周率に最も近い1回だけを残す"
      ],
      "answer": 0,
      "why": "毎回、乱数で点の位置を決め直すため、同じ数の点を打っても結果は変わります。偶然、同じ値になることもあります。点の数が多いほど推定値は一般にばらつきにくくなりますが、3回だけの比較では、差が大きくなる場合もあります。",
      "id": "py53-1",
      "kind": "example",
      "minutes": 8,
      "optional": false,
      "steps": [
        {
          "label": "見本を実行しましょう。点の数が 100、1000、10000 のとき、3つの推定値はどれくらいばらついていますか？",
          "statistic": "pi-estimates"
        },
        {
          "label": "コードを変えずにもう一度実行しましょう。同じ数の点を打っても、①と同じ結果になるでしょうか？",
          "statistic": "pi-estimates"
        }
      ]
    }
  ]
};

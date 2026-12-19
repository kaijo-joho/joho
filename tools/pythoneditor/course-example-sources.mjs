// Python講座の検証ページで使う見本原稿。ブロックのインデントは半角スペース4個です。
// 従来の教材と練習のIDを照合し、該当ステップの表示と★判定の両方に使います。
export const py33Matrix = `data = [
    [11, 12, 13, 14],
    [21, 22, 23, 24],
    [31, 32, 33, 34]
]`;

export const courseExampleSources = new Map([

  // 2-3. 繰り返し処理（while文）②
  // ループ変数の値によって条件分岐
  ["demo-py23-step-74e98efd", `n = 1

while n % 4 != 0 or n % 5 != 0:
    if n % 4 == 0:
        print(n, "は4で割り切れます")
    elif n % 5 == 0:
        print(n, "は5で割り切れます")
    else:
        print(n, "は4でも5でも割り切れません")
    n = n + 1
print("よって、", n, "は4と5で割り切れます。")`],

  // コラッツ予想
  ["demo-py23-step-babcb4a1", `n = 6
print(n)

while n > 1:
    if n % 2 == 0:
        n = n // 2
    else:
        n = 3 * n + 1
    print(n)`],

  // break文とは
  ["demo-py23-step-9d126764", `# iが3になったらbreakする
i = 0
while i < 10:
    if i == 3:   # iが3になったら
        break
    print(i, end=" ")
    i = i + 1`],

  // 意図的な無限ループ 1
  ["demo-py23-step-3c7ff495", `a = 0

while True:            # （break文が現れるまで）無限に繰り返す
    print(a, end=" ")  # aの値を出力
    a = a * 2 + 1      # aを2倍して1を足す
    if a > 100:        # aが100より大きくなったら
        break          # 繰り返しを終了

print(a, end=" ")             # 最後にaを出力（この時点で100を超えている）`],

  // 意図的な無限ループ 2
  ["demo-py23-step-4699d7dd", `while True:
    user_input = input("何か入力してください（exitで終了）: ")
    if user_input == "exit":
        break
    print("あなたが入力したのは:", user_input)`],

  // 2-4. 繰り返し処理（for文）①
  // for文の基本
  ["demo-py24-step-5e2e2a5f", `for i in range(5):
    print(i)`],

  // range関数とfor文
  ["demo-py24-step-6edc8bc5", `for i in range(11):
    print(i, end=" ")  # ※1`],

  // range(終了値)
  ["demo-py24-step-c6c2a18a", `for i in range(5):
    print(i, end=" ")`],

  // range(開始値,終了値)
  ["demo-py24-step-a7872126", `for i in range(10, 20):
    print(i, end=" ")`],

  // range(開始値,終了値,ステップ)
  ["demo-py24-step-385f0a9a", `for i in range(10, 20, 3):
    print(i, end=" ")`],

  // 減っていくforループ† 1
  ["demo-py24-step-7d20dec9", `for i in range(5, 0, -1):
    print(i, end=" ")`],

  // 減っていくforループ† 2
  ["demo-py24-step-7c65e471", `for i in range(5, -1, -1):
    print(i, end=" ")`],

  // 1〜10の和
  ["demo-py24-step-28191021", `total = 0     # 和を入れておく変数

for i in range(1, 11):   # 1〜10を順に i に代入する
    total = total + i       # totalに i を加えて total に代入する（for文の中なのでインデントを１つ下げる）

print(total)           # totalを出力する（for文の外なので、インデントを戻す）`],

  // *出力
  ["demo-py24-step-d094f799", `s = ""              # 文字列変数 *を格納する。初期値は空文字。

for i in range(5):  # 5回繰り返す
    s = s + "*"     # sに*を１つ結合する
    print(s)        # sを出力`],

  // 2-5. 繰り返し処理（for文）②
  // for文の中のif文
  ["demo-py25-step-64113ad9", `for i in range(1, 10):
    if i % 3 == 0:
        print(i)`],

  // for文のネスト
  ["demo-py25-step-24b86247", `for i in range(1, 10):
    for j in range(1, 10):
        if i * j < 10:       # 積が10未満の場合十の位を空欄にする
            print(" ", end="")    # ※1
        print(i * j, end=" ")    # ※2
    print()    # ※3`],

  // フラグの例
  ["demo-py25-step-c7276dfb", `year = 2024

is_leap_year = False  # 閏年フラグ

if year % 4 == 0: # ① 4で割り切れれば閏年フラグをTrueに
    is_leap_year = True

if year % 100 == 0: # ② 100で割り切れれば閏年フラグをFalseに
    is_leap_year = False

if year % 400 == 0: # ③ 400で割り切れれば閏年フラグをTrueに
    is_leap_year = True


if is_leap_year == True:
    print(year, "年は、閏年です。")
else:
    print(year, "年は、平年です。")`],

  // 3-1. リスト（list）
  // リスト内の要素を順番に取得する
  ["demo-py31-step-c7e790e0", `fruits = ["apple", "banana", "cherry", "durian"]

for fruit in fruits:
    print(fruit)`],

  // インデックス番号を用いて順番に取得する
  ["demo-py31-step-0435b9d8", `fruits = ["apple", "banana", "cherry", "durian"]

for i in range(len(fruits)):
    print(i, fruits[i])`],

  // リスト内の数値の計算
  ["demo-py31-step-5f9d835a", `numbers = [24, 83, 64, 37, 19]
doubled_numbers = []   # 空（カラ）のリストを用意

for number in numbers:
    doubled_numbers.append(number * 2)

print(doubled_numbers)`],

  // リスト内の数値の合計を求める
  ["demo-py31-step-bf0374e4", `numbers = [58, 95, 89, 56, 45, 59, 55, 42, 37, 67]

total = 0
for number in numbers:
    total = total + number

print(total)`],

  // 3-2. 関数定義（def文）
  // 三角形の面積を求める関数
  ["demo-py32-step-66735364", `def triangle_area(base, height):   # 関数を定義。引数としてbaseとheightの２つの値を受け取る。
    area = base * height / 2       # 関数内の処理。baseとheightをかけて２で割り、面積areaに代入する。
    return area                    # 関数はここまで。returnでareaの値を返す。


area = triangle_area(3, 4)         # 関数の呼び出し。3と4の値を関数triangle_areaに渡し、areaに代入。
print(area)                        # areaを出力`],

  // 例１ セ氏から華氏への換算
  ["demo-py32-step-3f3f124a", `def celsius_to_fahrenheit(x):    # セ氏から華氏に換算する関数
    y = x * 9 / 5 + 32
    return y


celsius = float(input("セ氏温度 = "))    # セ氏を入力し、float型に変換
fahrenheit = celsius_to_fahrenheit(celsius)    # ※関数を呼び出して、戻り値を代入
print("セ氏", celsius, "度 は、華氏", fahrenheit, "度 です。")`],

  // 例２ 二次方程式の解
  ["demo-py32-step-39e2bbfa", `import math


def quadratic_formula(a, b, c):  # 二次方程式の解を求める関数
    b_squared = b ** 2
    four_ac = 4 * a * c
    discriminant = b_squared - four_ac  # 判別式

    # 小数の丸め誤差を考慮して、差を取る前の2つの値を比較する。
    if math.isclose(b_squared, four_ac, rel_tol=1e-12):
        x = -b / (2 * a)
        return 0.0 if x == 0 else x
    if discriminant < 0:
        return False

    root = math.sqrt(discriminant)
    x1 = (-b - root) / (2 * a)
    x2 = (-b + root) / (2 * a)
    return [x1, x2]


a = float(input("a = "))
b = float(input("b = "))
c = float(input("c = "))

x = quadratic_formula(a, b, c)

if type(x) == bool:
    print("解なし")
elif type(x) == float:
    print("x =", x, "（重解）")
else:
    print("x =", x[0], ",", x[1])`],

  // 3-3. 2次元リスト
  ["demo-py33-step-1e2a8f9b", `${py33Matrix}
num = data[1][2]
print(num)`],

  ["demo-py33-step-e30e81df", `${py33Matrix}
row = data[1]
print(row)`],

  ["demo-py33-step-464958f4", `${py33Matrix}
data[1][2] = 99   # インデックス番号1の行、インデックス番号2の列の値を99にする。
print(data)`],

  ["demo-py33-step-783a00a3", `${py33Matrix}
print(len(data))`],

  ["demo-py33-step-7078c6a7", `${py33Matrix}
print(len(data[2]))`],

  // インデックス番号を用いて順番に取得する 1
  ["demo-py33-step-2181de84", `${py33Matrix}

for i in range(len(data)):           # iを0からlen(data)-1までループする
    for j in range(len(data[i])):    # jを0からlen(data[i])-1までループする
        print(data[i][j], end="\\t")  # インデックス番号iの行、jの列の要素(data[i][j])を出力し、タブ文字\\tで区切る（\\はoption⌥＋¥）
    print()                          # 内側のループが終わったら改行を入れる`],

  // インデックス番号を用いて順番に取得する 2
  ["demo-py33-step-4c08e9dc", `${py33Matrix}

for i in range(len(data)):
    print(data[i])`],

  // リスト内の要素を順番に取得する 1
  ["demo-py33-step-7436b7d4", `${py33Matrix}

for row in data:           # data内のリストを順番にrowに入れる
    for x in row:
        print(x, end="\\t") # タブ文字\\tで区切る（\\はoption⌥＋¥）
    print()                # 内側のループが終わったら改行を入れる`],

  // リスト内の要素を順番に取得する 2
  ["demo-py33-step-debe27ec", `${py33Matrix}

for row in data:  # data内のリストを順番にrowに入れる
    print(row)    # rowを表示`],

  // 3-4. 辞書（dictionary）
  // キーの一覧を取得する
  ["demo-py34-step-03996988", `#keys()メソッド
prices = {"幼児": 0, "小人": 5000, "中人": 7000, "一般": 8400}
keys = prices.keys()
print(keys)

for key in keys:
    print(key)`],

  // 値の一覧を取得する
  ["demo-py34-step-acc617fa", `#values()メソッド
prices = {"幼児": 0, "小人": 5000, "中人": 7000, "一般": 8400}
values = prices.values()
print(values)

for value in values:
    print(value)`],

  // ディクショナリー内の各要素をすべて取り出す
  ["demo-py34-step-950709b0", `prices = {"幼児": 0, "小人": 5000, "中人": 7000, "一般": 8400}
for key in prices:
    weekend_price = prices[key]
    weekday_price = int(weekend_price * 0.8)
    print(key + "は、平日:", weekday_price, "円，土日:", weekend_price, "円")`],

  // 4-1. リニアサーチ（線形探索法）
  // プログラム
  ["demo-py41-step-66e7909a", `arr = [10, 23, 45, 67, 89, 12, 3]
print(arr)
target = int(input("探索値: "))   # 探索値を入力させる

x = -1         # 探索値のインデックス番号（初期値: -1）
n = len(arr)   # 配列の長さ

for i in range(n):         # 配列の中を順番にループする
    if arr[i] == target:     # i番目の要素と探索値が等しければ
        x = i                  # xにiを代入する
        break                  # ループを終了する

if x != -1:                # xが-1ではない場合（探索値が見つかった場合）
    print(target, "のインデックス番号は", x)
else:                      # xが-1(初期値)の場合（探索値が存在しなかった場合）
    print(target, "は存在しません。")`],

  // 最大値探索のプログラム
  ["demo-py41-step-fb1f7891", `arr = [10, 23, 45, 67, 89, 12, 3]
print(arr)

n = len(arr)
max_value = arr[0]                  # 0番目の値を暫定の最大値max_valueに入れる。

for i in range(1, n):               # インデックス番号1から末尾まで繰り返す。
    if max_value < arr[i]:          # 暫定の最大値よりarr[i]が大きければ、
        max_value = arr[i]          # 暫定の最大値にarr[i]を代入する

print("最大値は", max_value)        # 配列を最後まで調べて、max_valueに入っている値が最大値と確定する`],

  // 最小値探索のプログラム
  ["demo-py41-step-5c79cd31", `arr = [10, 23, 45, 67, 89, 12, 3]
print(arr)

n = len(arr)
min_value = arr[0]                  # 0番目の値を暫定の最小値min_valueに入れる。

for i in range(1, n):               # インデックス番号1から末尾まで繰り返す。
    if min_value > arr[i]:          # 暫定の最小値よりarr[i]が小さければ、
        min_value = arr[i]          # 暫定の最小値にarr[i]を代入する

print("最小値は", min_value)        # 配列を最後まで調べて、min_valueに入っている値が最小値と確定する`],

  // 4-2. バイナリサーチ（二分探索法）
  // プログラム（基本）
  ["demo-py42-step-bebfc663", `arr = [1, 3, 5, 7, 9, 11, 13, 15, 17, 19]
print(arr)
target = int(input("探索値: "))

x = -1          # 探索値のインデックス番号（初期値: -1）
n = len(arr)

left = 0        # 探索範囲の左端の位置
right = n - 1   # 探索範囲の右端の位置

while left <= right:                # 探索範囲の左端と右端の間にデータがある限り繰り返す
    mid = (left + right) // 2       # 探索範囲の中央の位置
    if arr[mid] == target:          # 中央の値＝探索値のとき
        x = mid                     # xに中央の位置を代入して終了
        break
    elif arr[mid] < target:         # 中央の値＜探索値のとき、左端を中央の位置より１つ右に移動する
        left = mid + 1
    else:                           # 中央の値＞探索値のとき、右端を中央の位置より１つ左に移動する
        right = mid - 1

if x != -1:
    print(target, "のインデックス番号は", x)
else:
    print(target, "は存在しません。")`],

  // 4-3. バブルソート（単純交換法）
  // バブルソート
  ["demo-py43-step-c996dee4", `arr = [6, 3, 2, 0, 7, 1, 4, 5]            # 元のリスト
print("ソート前", arr)                    # ソート前を出力
n = len(arr)

for i in range(n - 1):                    # 調べる範囲の開始位置を１つずつ後へ移動していく
    for j in range(n - 2, i - 1, -1):     # 末尾から先頭に向かって、隣り合う２値を比較する
        if arr[j] > arr[j + 1]:           # 隣り合う２値の右側の値が小さかったら交換する
            tmp = arr[j]
            arr[j] = arr[j + 1]
            arr[j + 1] = tmp

print("ソート後", arr)                    # ソート後を出力`],

  // バブルソート（iとjの変化）
  ["demo-py43-step-b5634390", `n = 8
print("i", "j")
for i in range(n - 1):                    # 調べる範囲の開始位置を１つずつ後へ移動していく
    for j in range(n - 2, i - 1, -1):     # 末尾から先頭に向かって、隣り合う２値を比較する
        print(i, j)`],

  // バブルソート（途中経過を出力）
  ["demo-py43-step-71513605", `arr = [6, 3, 2, 0, 7, 1, 4, 5]            # 元のリスト
print(arr)                                # ソート前を出力
n = len(arr)

print("------------------------")

for i in range(n - 1):                    # 調べる範囲の開始位置を１つずつ後へ移動していく
    for j in range(n - 2, i - 1, -1):     # 末尾から先頭に向かって、隣り合う２値を比較する
        if arr[j] > arr[j + 1]:           # 隣り合う２値の右側の値が小さかったら交換する
            tmp = arr[j]
            arr[j] = arr[j + 1]
            arr[j + 1] = tmp
            print(arr)                    # 途中経過を出力

print("------------------------")
print(arr)                                # ソート後を出力`],

  // 4-4. 選択ソート（単純選択法）
  // プログラム
  ["demo-py44-step-cf89bd88", `arr = [6, 3, 2, 0, 7, 1, 4, 5] # 元のリスト
print(arr)    # ソート前を出力
n = len(arr)

print("------------------------")

for i in range(n - 1):                # 未整列の左端を1つずつ後にずらしていく（繰り返しインデックスの変数をiとする）
    min_index = i                     # 暫定最小値の位置（初期値は未整列の先頭のインデックス=i）
    for j in range(i + 1, n):         # 未整列部分の2番目(i+1)から末尾まで繰り返す（繰り返しインデックスの変数をjとする）
        if arr[min_index] > arr[j]:   # 暫定最小値よりもインデックス番号jの値が小さければ、
            min_index = j             # 暫定最小値の位置をインデックス番号jとする
    # 内側のループを終えると、未整列部分の最小値が arr[min_index] に決まる
    if min_index != i:                # インデックス番号iの要素と未整列の最小値を交換する
        tmp = arr[min_index]
        arr[min_index] = arr[i]
        arr[i] = tmp
    print(arr)                        # 外側のループが1周終わるごとに表示

print("------------------------")
print(arr)    # ソート後を出力`],

  // 4-5. 挿入ソート（単純挿入法）
  // 挿入ソート
  ["demo-py45-step-ee8191a2", `arr = [6, 3, 2, 0, 7, 1, 4, 5] # 元のリスト
print(arr)    # ソート前を出力
n = len(arr)
print("------------------------")

for i in range(1, n):              # 未整列部分から、順番に１つずつ値を取り出していく
    tmp = arr[i]                   # 挿入する値を変数tmpに入れる
    ins = 0                        # 挿入する位置の変数(初期値は暫定的に0)

    for j in range(i - 1, -1, -1): # 整列済みのどこに挿入すればいいかを、後から前に向かって順番に比較していく
        if arr[j] > tmp:           # arr[j] が tmp より大きければ、
            arr[j + 1] = arr[j]    # 調べた値を１つずつ後にずらす
        else:                      # そうでなければ、
            ins = j + 1            # 挿入する位置を j + 1 に確定する
            break                  # ずらす処理を止める

    arr[ins] = tmp                 # ずらす処理が終わった位置に挿入する値を入れる
    print(arr)                     # 途中経過を出力

print("------------------------")
print(arr)     # ソート後`],

  // 挿入ソート
  ["demo-py45-step-2a7fb17f", `arr = [6, 3, 2, 0, 7, 1, 4, 5] # 元のリスト
print(arr)    # ソート前を出力
n = len(arr)
print("------------------------")

for i in range(1, n):                  # 未整列部分から、順番に１つずつ値を取り出していく
    tmp = arr[i]                   # 挿入する値を変数tmpに入れる
    j = i - 1                      # jはiのひとつ前から先頭に向かって1ずつ減らしながら繰り返す
    while j >= 0 and arr[j] > tmp: # jの値が0以上 かつ arr[j] が tmp よりも大きいあいだ繰り返す
        arr[j + 1] = arr[j]    # arr[j] をひとつ右に移動する
        j = j - 1              # jの値を1減らす（ひとつ前の要素を次の対象とする）
    arr[j + 1] = tmp               # whileループが終わったら（tmpよりも大きい要素は１つずつ右に移動している）、arr[j + 1]にtmpを代入する
    print(arr)

print("------------------------")
print(arr)     # ソート後`],

  // 4-6. クイックソート
  // プログラム（位置交換）
  ["demo-py46-step-4b157297", `def quick_sort(arr, start, end):
    if start >= end:  # startがend以上の場合、処理を終了
        return

    middle = (start + end) // 2   # 中央の位置を求める
    pivot = arr[middle]           # pivotを求める
    left = start                  # 左側の比較対象のインデックス番号
    right = end                   # 右側の比較対象のインデックス番号

    while left <= right:          # leftがright以下のあいだ繰り返す（leftがrightより大きくなったら繰り返しを止める）
        while arr[left] < pivot:    # 左側の値がpivotより小さければ、１つ右の値を対象にする
            left = left + 1
        while arr[right] > pivot:   # 右側の値がpivotより大きければ、１つ左の値を対象にする
            right = right - 1

        if left <= right:           # leftがright以下の場合、要素を交換し、leftとrightを次に進める
            tmp = arr[left]
            arr[left] = arr[right]
            arr[right] = tmp

            left = left + 1
            right = right - 1

    # ここまでで、左側にpivot以下の値、右側にpivot以上の値が移動している
    # 再帰的にクイックソートを左側の配列と右側の配列で実行
    quick_sort(arr, start, right) # 左側の配列についてクイックソートを実行
    quick_sort(arr, left, end)    # 右側の配列についてクイックソートを実行

arr = [6, 3, 2, 0, 7, 1, 4, 5]
print(arr)                      # 元の配列の表示

quick_sort(arr, 0, len(arr) - 1)  # クイックソート関数を呼び出し

print(arr)                      # ソート後の配列の表示`],

  // クイックソート（配列を返す）
  ["demo-py46-step-b765cb89", `def quick_sort(arr):
    # ソートすべき要素が1つ以下の場合、そのまま返す
    if len(arr) <= 1:
        return arr

    # ピボットとして中央の要素を選択
    pivot = arr[len(arr) // 2]
    left = []
    middle = []
    right = []

    # arrの要素を、ピボットより小さいか、等しいか、大きいかに基づいて、
    # left, middle, rightのリストに分ける
    for x in arr:
        if x < pivot:
            left.append(x)
        elif x == pivot:
            middle.append(x)
        else:
            right.append(x)

    # 配列leftと配列rightを再帰的にソートし、結果を連結して返す
    return quick_sort(left) + middle + quick_sort(right)


arr = [6, 3, 2, 0, 7, 1, 4, 5] # 元のリスト
print(arr)    # ソート前を出力

arr = quick_sort(arr)  # クイックソートを実行

print(arr)    # ソート後`],

  // クイックソート（内包表記）
  ["demo-py46-step-0e6bf431", `def quick_sort(arr):
    # ソートすべき要素が1つ以下の場合、そのまま返す
    if len(arr) <= 1:
        return arr

    pivot = arr[len(arr) // 2]
    left = [x for x in arr if x < pivot]       # pivotよりも小さい値を配列leftに格納
    middle = [x for x in arr if x == pivot]    # pivotと等しい値を配列middleに格納
    right = [x for x in arr if x > pivot]      # pivotよりも大きい値を配列rightに格納

    return quick_sort(left) + middle + quick_sort(right) # 配列leftと配列rightを再帰的にソートし、結果を連結して返す


arr = [6, 3, 2, 0, 7, 1, 4, 5]   # 元のリスト
print(arr)    # ソート前

arr = quick_sort(arr) # クイックソートを実行

print(arr)    # ソート後`],

  // 5-1. グラフの表示
  // リサジュー曲線
  ["demo-py51-step-6b822679", `import matplotlib.pyplot as plt # matplotlib: グラフを表示するためのライブラリ
import japanize_matplotlib      # japanize_matplotlib: matplotlibを日本語化するためのライブラリ
import numpy as np              # numpy: 数値計算用のライブラリ

# パラメータの設定
a = 3
b = 4

delta = np.pi / 2  # 90度の位相差
t = np.linspace(-np.pi, np.pi, 1000)  # -π〜+πまでの範囲に1000個の値を生成

# リサジュー曲線の方程式
x = np.sin(a * t + delta)
y = np.sin(b * t)

# グラフの作成と表示
plt.figure(figsize=(6, 6))
plt.plot(x, y)
plt.title("Lissajous Curve")
plt.xlabel("x")
plt.ylabel("y")
plt.axvline(0, color="black", lw=1)  # x=0の線（y軸）
plt.axhline(0, color="black", lw=1)  # y=0の線（x軸）
plt.axis("equal")                    # x軸とy軸の1目盛りの長さをそろえる
plt.grid(True)
plt.show()`],

  // 5-3. 確率モデル
  // 円周率の近似計算
  ["demo-py53-step-23470b8c", `import matplotlib.pyplot as plt # matplotlib: グラフを表示するためのライブラリ
import japanize_matplotlib      # japanize_matplotlib: matplotlibを日本語化するためのライブラリ
import numpy as np              # numpy: 数値計算用のライブラリ
import random

n = 5000  # 試行回数
cnt = 0   # 円の中に入った点の数

x1 = []
x2 = []
y1 = []
y2 = []

for i in range(n):
    x = random.random()
    y = random.random()

    if x ** 2 + y ** 2 <= 1.0:
        x1.append(x)
        y1.append(y)
        cnt = cnt + 1
    else:
        x2.append(x)
        y2.append(y)

print("n =", n)
print("cnt =", cnt)
print("π =", cnt / n * 4)

# グラフを表示
plt.figure(figsize=(6, 6))  # グラフのサイズを設定
plt.scatter(x1, y1, color="red", s=1, label="円の内側")
plt.scatter(x2, y2, color="blue", s=1, label="円の外側")

# 単位円の第1象限部分を表示
circle_x = np.linspace(0, 1, 200)
circle_y = np.sqrt(1 - circle_x ** 2)
plt.plot(circle_x, circle_y, color="black", linewidth=1.5, label="円周")

plt.title("モンテカルロ法による円周率のシミュレーション")  # グラフのタイトル
plt.xlim(0, 1)
plt.ylim(0, 1)
plt.axis("equal")
plt.grid(True)
plt.legend(loc="lower left")
plt.show()`],

  // 株価の変動シミュレーション①
  ["demo-py53-step-dd59fc46", `import random
import matplotlib.pyplot as plt

# 初期設定
initial_price = 100  # 初期株価
days = 50  # 変動させる日数
prices = []  # 日ごとの株価

# 初期株価をリストに追加
prices.append(initial_price)

# シミュレーション開始
current_price = initial_price
for i in range(days):
    # -3%〜+3%のランダムな増減
    change_rate = random.uniform(-0.03, 0.03)  # -3%～+3%のランダムな変動
    current_price = current_price * (1 + change_rate)
    prices.append(current_price)

# グラフの表示
plt.plot(range(days + 1), prices, marker="o")
plt.xlabel("Day")
plt.ylabel("Stock Price")
plt.title("Stock Price Simulation")
plt.grid(True)
plt.show()`],

  // 株価の変動シミュレーション②
  ["demo-py53-step-279d9290", `import random
import matplotlib.pyplot as plt

# 初期設定
initial_price = 100  # 初期株価
days = 100  # シミュレーションする日数
trend = 0.002  # 上昇のトレンド要素（正の値で上昇、負の値で下降）
prices = [initial_price]  # 日ごとの株価

# シミュレーション開始
current_price = initial_price
for i in range(days):
    # 日ごとにボラティリティをランダムに設定（例: 1%から5%）
    daily_volatility = random.uniform(0.01, 0.05)

    # トレンド + ランダムな変動（ボラティリティに基づく）
    change_rate = trend + random.gauss(0, daily_volatility)  # 正規分布に基づく変動

    # 株価の更新
    current_price = current_price * (1 + change_rate)
    prices.append(current_price)

# グラフの表示
plt.plot(range(days + 1), prices, marker="o", markersize=2, linestyle="-")
plt.xlabel("Day")
plt.ylabel("Stock Price")
plt.title("Stock Price Simulation")
plt.grid(True)
plt.show()`],
]);

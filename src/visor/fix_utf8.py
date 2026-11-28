import sys, pathlib, glob

def cp_byte(ch):
    try:
        return ch.encode("cp1252")[0]
    except Exception:
        o = ord(ch)
        return o if o < 256 else None

def repair(s):
    out, i, n = [], 0, len(s)
    while i < n:
        b = cp_byte(s[i])
        need = 0
        if b is not None:
            if 0xC2 <= b <= 0xDF: need = 1
            elif 0xE0 <= b <= 0xEF: need = 2
            elif 0xF0 <= b <= 0xF4: need = 3
        if need and i + need < n + 0 and i + need <= n - 1 + 0 or (need and i + need < n + 1 and i + need <= n):
            seq = [b]
            ok = True
            for k in range(1, need + 1):
                if i + k >= n: ok = False; break
                bk = cp_byte(s[i + k])
                if bk is None or not (0x80 <= bk <= 0xBF): ok = False; break
                seq.append(bk)
            if ok:
                try:
                    out.append(bytes(seq).decode("utf-8")); i += need + 1; continue
                except UnicodeDecodeError:
                    pass
        out.append(s[i]); i += 1
    return "".join(out)

if __name__ == "__main__":
    skip = {"config.js"}
    paths = []
    for a in sys.argv[1:]:
        paths.extend(sorted(glob.glob(a)) or [a])
    for p in paths:
        f = pathlib.Path(p)
        if f.name in skip: print("omitido", f); continue
        raw = f.read_bytes()
        txt = raw.decode("utf-8-sig")
        fixed = repair(txt)
        if fixed != txt:
            f.write_bytes(fixed.encode("utf-8"))
            print("reparado", f)
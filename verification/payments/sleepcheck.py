import subprocess,sys,re
a,b=sys.argv[1:3]
L=[l for l in subprocess.check_output(['pmset','-g','log'],text=True,errors='replace').splitlines() if re.search(r'Entering Sleep|DarkWake|Wake from',l)]
h=[l for l in L if a<=l[:19]<=b]
print('SLEEP-OVERLAP' if h else 'no-sleep',len(h),h[:1]);sys.exit(1 if h else 0)

import os

files = ['tracker.html', 'revision.html', 'analytics.html']
for filename in files:
    filepath = os.path.join(r'c:\Users\Prash\Desktop\DSA TRACKER\frontend', filename)
    with open(filepath, 'r', encoding='utf-8') as f:
        content = f.read()

    if './css/dark-mode.css' not in content:
        content = content.replace('</head>', '  <link rel="stylesheet" href="./css/dark-mode.css" />\n</head>')

    if './js/theme.js' not in content:
        content = content.replace('<script src="./js/api.js"></script>', '  <script src="./js/theme.js"></script>\n  <script src="./js/utils.js"></script>\n  <script src="./js/api.js"></script>')

    with open(filepath, 'w', encoding='utf-8') as f:
        f.write(content)

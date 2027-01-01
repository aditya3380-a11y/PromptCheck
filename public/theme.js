try{document.documentElement.dataset.theme=JSON.parse(localStorage.getItem('promptcheck:theme')||'"light"')}catch(e){document.documentElement.dataset.theme='light'}

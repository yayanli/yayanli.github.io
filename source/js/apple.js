(function () {
  'use strict';

  var CHEVRON = '<span class="hero-chevron" aria-hidden="true">›</span>';

  function init() {
    // Home hero: Apple-style text links under the subtitle
    var siteInfo = document.querySelector('#page-header.full_page #site-info');
    if (siteInfo && !siteInfo.querySelector('.hero-actions')) {
      var actions = document.createElement('div');
      actions.className = 'hero-actions';
      actions.innerHTML =
        '<a class="hero-link" href="#recent-posts">阅读文章' + CHEVRON + '</a>' +
        '<a class="hero-link" href="/about/">关于我' + CHEVRON + '</a>';
      siteInfo.appendChild(actions);
    }

    // Home: section heading + card call-to-action + whole-card click
    var recent = document.querySelector('#recent-posts');
    if (recent) {
      var items = recent.querySelector('.recent-post-items');
      if (items && !recent.querySelector('.apple-section-head')) {
        var head = document.createElement('div');
        head.className = 'apple-section-head';
        head.innerHTML = '<h2>最新文章</h2><a href="/archives/">全部文章' + CHEVRON + '</a>';
        recent.insertBefore(head, items);
      }

      if (items) {
        Array.prototype.forEach.call(items.querySelectorAll('.recent-post-item'), function (item) {
          var title = item.querySelector('.article-title');
          var info = item.querySelector('.recent-post-info');

          if (title && info && !info.querySelector('.apple-card-cta')) {
            var cta = document.createElement('a');
            cta.className = 'apple-card-cta';
            cta.href = title.getAttribute('href');
            cta.innerHTML = '阅读文章' + CHEVRON;
            info.appendChild(cta);
          }

          if (!item.classList.contains('apple-card-clickable')) {
            item.classList.add('apple-card-clickable');
            item.addEventListener('click', function (event) {
              if (event.target.closest('a, button')) return;
              if (window.getSelection && String(window.getSelection()).length > 0) return;
              var link = item.querySelector('.article-title, .apple-card-cta');
              if (link) window.location.href = link.getAttribute('href');
            });
          }
        });
      }
    }

    // Archive: make each row fully clickable
    Array.prototype.forEach.call(
      document.querySelectorAll('#archive .article-sort-item.no-article-cover'),
      function (row) {
        if (row.classList.contains('apple-card-clickable')) return;
        row.classList.add('apple-card-clickable');
        row.addEventListener('click', function (event) {
          if (event.target.closest('a, button')) return;
          if (window.getSelection && String(window.getSelection()).length > 0) return;
          var link = row.querySelector('.article-sort-item-title');
          if (link) window.location.href = link.getAttribute('href');
        });
      }
    );
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

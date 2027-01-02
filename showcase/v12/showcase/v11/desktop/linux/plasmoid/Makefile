PACKAGE := package

.PHONY: test preview install upgrade uninstall

test:
	python3 -m unittest discover -s tests -p 'test_*.py' -v

preview:
	plasmoidviewer -a $(PACKAGE)

install:
	./install.sh

upgrade:
	./install.sh upgrade

uninstall:
	./uninstall.sh
